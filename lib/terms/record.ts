import { encryptStoredText } from "@/lib/crypto/stored-text";
import { getSupabase } from "@/lib/db/client";
import { logAppInfo } from "@/lib/log/safe";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isTermsAcceptanceId(value: string | null | undefined): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

/** Stored before the Checkout Session exists; returns the acceptance ID. */
export async function insertTermsAcceptance(
  row: Record<string, string | number | boolean | null>
): Promise<string> {
  const { data, error } = await getSupabase()
    .from("terms_acceptances")
    .insert(row)
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

/**
 * terms_acceptances is append-only: a database trigger lets these Stripe
 * columns go from empty to a value once, and rejects every other change.
 */
export async function attachCheckoutSession(
  acceptanceId: string,
  checkoutSessionId: string
): Promise<void> {
  const { error } = await getSupabase()
    .from("terms_acceptances")
    .update({ stripe_checkout_session_id: checkoutSessionId })
    .eq("id", acceptanceId)
    .is("stripe_checkout_session_id", null);
  if (error) throw error;
}

/** checkout.session.completed: who paid, for which customer and subscription. */
export async function linkTermsAcceptanceToCheckout(input: {
  acceptanceId: string;
  tenantId: string;
  checkoutSessionId: string;
  customerId: string | null;
  subscriptionId: string | null;
  payerEmail: string | null;
}): Promise<boolean> {
  const { data, error } = await getSupabase()
    .from("terms_acceptances")
    .update({
      stripe_checkout_session_id: input.checkoutSessionId,
      stripe_customer_id: input.customerId,
      stripe_subscription_id: input.subscriptionId,
      payer_email: encryptStoredText(input.payerEmail),
      linked_at: new Date().toISOString(),
    })
    .eq("id", input.acceptanceId)
    .eq("tenant_id", input.tenantId)
    .is("linked_at", null)
    .select("id");
  if (error) throw error;
  const linked = (data ?? []).length > 0;
  if (!linked) {
    // Already linked (a resent event) or an ID that doesn't belong to this tenant.
    logAppInfo("terms_acceptance_link", {
      acceptanceId: input.acceptanceId,
      checkoutSessionId: input.checkoutSessionId,
      outcome: "no_unlinked_row",
    });
  }
  return linked;
}
