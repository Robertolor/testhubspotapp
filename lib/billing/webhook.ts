import Stripe from "stripe";
import { getSupabase } from "@/lib/db/client";
import { errorMessage, logAppWarn } from "@/lib/log/safe";
import {
  isTermsAcceptanceId,
  linkTermsAcceptanceToCheckout,
} from "@/lib/terms/record";
import { getAppUrl } from "@/lib/utils";
import { getStripe } from "./stripe";
import {
  findTenantIdForStripeSubscription,
  upsertBillingFromSubscription,
} from "./subscription";

const HANDLED_TYPES = new Set([
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.paid",
  "invoice.payment_failed",
]);

export function isHandledStripeEvent(type: string): boolean {
  return HANDLED_TYPES.has(type);
}

export async function handleStripeEvent(event: Stripe.Event): Promise<void> {
  if (!isHandledStripeEvent(event.type)) return;

  const inserted = await claimStripeEvent(event);
  if (!inserted) return;

  try {
    await processStripeEvent(event);
  } catch (error) {
    await getSupabase().from("stripe_events").delete().eq("id", event.id);
    throw error;
  }
}

async function claimStripeEvent(event: Stripe.Event): Promise<boolean> {
  const { error } = await getSupabase().from("stripe_events").insert({
    id: event.id,
    type: event.type,
  });
  if (error?.code === "23505") return false;
  if (error) throw error;
  return true;
}

/** Deleted tenants (Settings "Delete my data" or uninstall retention) have no row to update. */
async function tenantExists(tenantId: string): Promise<boolean> {
  const { data, error } = await getSupabase()
    .from("tenants")
    .select("id")
    .eq("id", tenantId)
    .maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

const ENDED_STATUSES = new Set(["canceled", "incomplete_expired"]);

/**
 * A subscription whose tenant is gone (Delete my data while Checkout was open,
 * or an event that arrived after deletion) must not keep charging. Only cancel
 * subscriptions this deployment created: Stripe sends every account event to
 * every endpoint, so another environment's tenants also look "missing" here.
 */
export function shouldCancelOrphanedSubscription(
  subscription: Pick<Stripe.Subscription, "status" | "metadata">,
  appUrl: string
): boolean {
  if (ENDED_STATUSES.has(subscription.status)) return false;
  const createdBy = subscription.metadata?.app_url?.replace(/\/$/, "");
  return Boolean(createdBy) && createdBy === appUrl.replace(/\/$/, "");
}

async function upsertIfTenantExists(
  input: Parameters<typeof upsertBillingFromSubscription>[0],
  eventType: string
): Promise<void> {
  if (await tenantExists(input.tenantId)) {
    await upsertBillingFromSubscription(input);
    return;
  }

  const { subscription } = input;
  if (shouldCancelOrphanedSubscription(subscription, getAppUrl())) {
    await getStripe().subscriptions.cancel(subscription.id, {
      prorate: false,
      invoice_now: false,
    });
    console.warn("Stripe subscription for deleted tenant canceled", {
      type: eventType,
      subscriptionId: subscription.id,
    });
    return;
  }

  console.warn("Stripe event for deleted or unknown tenant ignored", {
    type: eventType,
    subscriptionId: subscription.id,
  });
}

async function processStripeEvent(event: Stripe.Event): Promise<void> {
  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    await handleCheckoutCompleted(session);
    return;
  }

  if (
    event.type === "customer.subscription.created" ||
    event.type === "customer.subscription.updated" ||
    event.type === "customer.subscription.deleted"
  ) {
    const subscription = event.data.object as Stripe.Subscription;
    const tenantId = await findTenantIdForStripeSubscription(subscription);
    if (!tenantId) {
      console.warn("Stripe subscription event missing tenant mapping", {
        type: event.type,
        subscriptionId: subscription.id,
      });
      return;
    }
    await upsertIfTenantExists({ tenantId, subscription }, event.type);
    return;
  }

  if (event.type === "invoice.paid" || event.type === "invoice.payment_failed") {
    const invoice = event.data.object as Stripe.Invoice;
    const subscriptionId = subscriptionIdFromInvoice(invoice);
    if (!subscriptionId) return;
    const subscription = await getStripe().subscriptions.retrieve(subscriptionId);
    const tenantId = await findTenantIdForStripeSubscription(subscription);
    if (!tenantId) return;
    await upsertIfTenantExists(
      { tenantId, subscription, billingEmail: invoice.customer_email },
      event.type
    );
  }
}

async function handleCheckoutCompleted(
  session: Stripe.Checkout.Session
): Promise<void> {
  const tenantId =
    session.client_reference_id || session.metadata?.tenant_id || null;
  if (!tenantId) {
    console.warn("Checkout session missing tenant_id", session.id);
    return;
  }
  if (session.mode !== "subscription") return;

  const subscriptionId =
    typeof session.subscription === "string"
      ? session.subscription
      : session.subscription?.id;
  if (!subscriptionId) return;

  const payerEmail = session.customer_details?.email ?? session.customer_email;
  await linkTermsAcceptance(session, tenantId, subscriptionId, payerEmail);

  const subscription = await getStripe().subscriptions.retrieve(subscriptionId);
  await upsertIfTenantExists(
    {
      tenantId,
      subscription,
      billingEmail: payerEmail,
    },
    "checkout.session.completed"
  );
}

/**
 * Ties the Terms acceptance recorded before Checkout to who paid. Best effort:
 * a failure must not stop the subscription from being saved, and the
 * acceptance ID stays on the session and subscription metadata in Stripe.
 */
async function linkTermsAcceptance(
  session: Stripe.Checkout.Session,
  tenantId: string,
  subscriptionId: string,
  payerEmail: string | null | undefined
): Promise<void> {
  const acceptanceId = session.metadata?.terms_acceptance_id?.trim();
  if (!acceptanceId) {
    // Ours (tenant_id metadata) but started before the Terms pop-up existed.
    // Other products on the shared Stripe account have neither.
    if (session.metadata?.tenant_id) {
      logAppWarn("terms_acceptance_link", {
        checkoutSessionId: session.id,
        outcome: "no_acceptance_id",
      });
    }
    return;
  }
  if (!isTermsAcceptanceId(acceptanceId)) {
    logAppWarn("terms_acceptance_link", {
      checkoutSessionId: session.id,
      outcome: "invalid_acceptance_id",
    });
    return;
  }
  const customerId =
    typeof session.customer === "string"
      ? session.customer
      : session.customer?.id ?? null;
  try {
    await linkTermsAcceptanceToCheckout({
      acceptanceId,
      tenantId,
      checkoutSessionId: session.id,
      customerId,
      subscriptionId,
      payerEmail: payerEmail ?? null,
    });
  } catch (error) {
    logAppWarn("terms_acceptance_link", {
      acceptanceId,
      checkoutSessionId: session.id,
      outcome: "link_failed",
      message: errorMessage(error),
    });
  }
}

function subscriptionIdFromInvoice(invoice: Stripe.Invoice): string | null {
  const parentSub = invoice.parent?.subscription_details?.subscription;
  if (typeof parentSub === "string") return parentSub;
  if (parentSub && typeof parentSub === "object" && "id" in parentSub) {
    return parentSub.id;
  }
  const legacy = (invoice as { subscription?: string | { id: string } | null })
    .subscription;
  if (typeof legacy === "string") return legacy;
  if (legacy && typeof legacy === "object") return legacy.id;
  return null;
}
