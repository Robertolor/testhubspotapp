import { APP_NAME } from "@/lib/brand";

/** Published commercial offer. Stripe TEST/live Price must match this amount. */
export const BILLING_OFFER = {
  productName: APP_NAME,
  monthlyAmountUsd: 150,
  monthlyAmountCents: 15_000,
  currency: "usd",
  interval: "month",
  trialDays: 14,
} as const;

export const BILLING_MONTHLY_PRICE_LABEL = "$150/month";
export const BILLING_TRIAL_LABEL = "14-day trial";

export function monthlyCheckoutButtonLabel(includeTrial: boolean): string {
  return includeTrial
    ? "Start 14-day trial — then $150/month"
    : "Subscribe — $150/month";
}
