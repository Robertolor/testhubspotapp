import {
  buildCheckoutSessionCreateParams,
  shouldIncludeCheckoutTrial,
} from "./checkout";
import { BILLING_OFFER } from "./offer";
import { shouldCancelOrphanedSubscription } from "./webhook";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

assert(shouldIncludeCheckoutTrial(null), "first checkout includes trial");
assert(shouldIncludeCheckoutTrial("incomplete"), "incomplete retry includes trial");
assert(
  !shouldIncludeCheckoutTrial("canceled"),
  "canceled customer does not get a second trial"
);
assert(
  !shouldIncludeCheckoutTrial("trialing"),
  "already trialing does not start another trial"
);

const withTrial = buildCheckoutSessionCreateParams({
  tenantId: "tenant-1",
  portalId: 123,
  priceId: "price_monthly",
  trialDays: 14,
  includeTrial: true,
  successUrl: "https://example.com/billing?checkout=success",
  cancelUrl: "https://example.com/billing?checkout=canceled",
  appUrl: "https://example.com",
  termsAcceptanceId: "7f0c2c6e-9a51-4d63-8f43-2b1d6e0a9c11",
});

assert(withTrial.mode === "subscription", "mode is subscription");
assert(withTrial.payment_method_collection === "always", "card required");
assert(
  !("payment_method_data" in withTrial),
  "Checkout must not collect card numbers on our server"
);
assert(
  withTrial.subscription_data?.trial_period_days === BILLING_OFFER.trialDays,
  "trial days set"
);
assert(BILLING_OFFER.monthlyAmountUsd === 150, "published monthly price is $150");
assert(BILLING_OFFER.trialDays === 14, "published trial is 14 days");
assert(withTrial.client_reference_id === "tenant-1", "tenant on session");
assert(
  withTrial.subscription_data?.metadata?.tenant_id === "tenant-1",
  "tenant on subscription metadata"
);
assert(!withTrial.customer, "no customer on first checkout");

const returning = buildCheckoutSessionCreateParams({
  tenantId: "tenant-1",
  portalId: 123,
  priceId: "price_monthly",
  trialDays: 14,
  includeTrial: false,
  customerId: "cus_123",
  successUrl: "https://example.com/ok",
  cancelUrl: "https://example.com/cancel",
  appUrl: "https://example.com",
  termsAcceptanceId: "7f0c2c6e-9a51-4d63-8f43-2b1d6e0a9c11",
});
assert(!returning.subscription_data?.trial_period_days, "no second trial");
assert(returning.customer === "cus_123", "reuse Stripe customer");

assert(
  withTrial.subscription_data?.metadata?.app_url === "https://example.com",
  "subscription records which deployment created it"
);
assert(
  withTrial.metadata?.terms_acceptance_id === "7f0c2c6e-9a51-4d63-8f43-2b1d6e0a9c11",
  "Checkout Session carries the Terms acceptance ID"
);
assert(
  withTrial.subscription_data?.metadata?.terms_acceptance_id ===
    "7f0c2c6e-9a51-4d63-8f43-2b1d6e0a9c11",
  "subscription carries the Terms acceptance ID"
);
assert(
  !("consent_collection" in withTrial),
  "Terms are accepted in the app, not with Stripe's account-wide Terms checkbox"
);

const app = "https://syncformindbody.methoddata.com";
const orphan = (status: string, appUrl?: string) =>
  shouldCancelOrphanedSubscription(
    { status: status as "active", metadata: appUrl ? { app_url: appUrl } : {} },
    app
  );
assert(orphan("trialing", app), "orphaned trial from this deployment is canceled");
assert(orphan("active", `${app}/`), "trailing slash still matches");
assert(!orphan("active", "https://testhubspotapp.vercel.app"), "another environment's subscription is left alone");
assert(!orphan("active"), "subscriptions without app_url (created before this change) are left alone");
assert(!orphan("canceled", app), "already canceled is not canceled again");

console.log("billing checkout self-check passed");
