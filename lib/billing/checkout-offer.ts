import type Stripe from "stripe";
import { logAppError, logAppWarn } from "@/lib/log/safe";
import { formatOfferAmount, type CheckoutOfferTerms } from "@/lib/terms/wording";
import {
  getBillingTrialDays,
  getStripePriceId,
  hasYearlyPrice,
  type BillingInterval,
} from "./config";
import { BILLING_OFFER } from "./offer";
import { getStripe } from "./stripe";

export interface CheckoutOffer {
  checkoutInterval: BillingInterval;
  priceId: string;
  terms: CheckoutOfferTerms;
}

const PRICE_CACHE_MS = 10 * 60 * 1000;
const priceCache = new Map<string, { price: Stripe.Price; expiresAt: number }>();

async function retrievePrice(priceId: string): Promise<Stripe.Price> {
  const cached = priceCache.get(priceId);
  if (cached && cached.expiresAt > Date.now()) return cached.price;
  const price = await getStripe().prices.retrieve(priceId);
  priceCache.set(priceId, { price, expiresAt: Date.now() + PRICE_CACHE_MS });
  return price;
}

/** Only a flat price charged every month or every year can be described in the pop-up. */
export function offerTermsFromPrice(
  price: Pick<Stripe.Price, "unit_amount" | "currency" | "recurring">,
  trialDays: number | null
): CheckoutOfferTerms | null {
  const recurring = price.recurring;
  if (price.unit_amount == null || !price.currency || !recurring) return null;
  const interval = recurring.interval;
  if (interval !== "month" && interval !== "year") return null;
  if ((recurring.interval_count ?? 1) !== 1) return null;
  if (recurring.usage_type === "metered") return null;
  return {
    amountCents: price.unit_amount,
    currency: price.currency,
    interval: interval === "year" ? "year" : "month",
    trialDays,
  };
}

/**
 * What Checkout will charge, read from the Stripe price that checkout uses, so
 * the pop-up and the acceptance record state the real amount.
 */
export async function getCheckoutOffer(
  checkoutInterval: BillingInterval,
  includeTrial: boolean
): Promise<CheckoutOffer> {
  const priceId = getStripePriceId(checkoutInterval);
  const price = await retrievePrice(priceId);
  const terms = offerTermsFromPrice(
    price,
    includeTrial ? getBillingTrialDays() : null
  );
  if (!terms) {
    throw new Error(
      `Stripe price for ${checkoutInterval} checkout is not a flat monthly or yearly price`
    );
  }
  if (
    checkoutInterval === "monthly" &&
    (terms.amountCents !== BILLING_OFFER.monthlyAmountCents ||
      terms.currency !== BILLING_OFFER.currency ||
      terms.interval !== BILLING_OFFER.interval)
  ) {
    // The Terms (section 5) state the published offer; the pop-up states the Stripe price.
    logAppWarn("checkout_offer", {
      outcome: "price_differs_from_published_offer",
      priceId,
      amountCents: terms.amountCents,
      currency: terms.currency,
    });
  }
  return { checkoutInterval, priceId, terms };
}

/** "$150/month" (or whatever the Stripe price is) for an offer. */
export function offerPriceLabel(terms: CheckoutOfferTerms): string {
  return `${formatOfferAmount(terms.amountCents, terms.currency)}/${terms.interval}`;
}

/**
 * The list price for page text (home, setup, setup guide), read from the same
 * Stripe price Checkout charges, so changing the price in Stripe changes the
 * text. null when Stripe can't be reached; callers then leave the amount out.
 */
export async function getListPrice(): Promise<{
  price: string;
  trialDays: number;
} | null> {
  try {
    const offer = await getCheckoutOffer("monthly", true);
    return {
      price: offerPriceLabel(offer.terms),
      trialDays: offer.terms.trialDays ?? getBillingTrialDays(),
    };
  } catch (error) {
    logAppError("list_price", error);
    return null;
  }
}

/** For the Billing page: an offer that can't be loaded is null, and its button isn't shown. */
export async function loadCheckoutOffers(includeTrial: boolean): Promise<{
  monthly: CheckoutOffer | null;
  yearly: CheckoutOffer | null;
}> {
  const load = async (checkoutInterval: BillingInterval) => {
    try {
      return await getCheckoutOffer(checkoutInterval, includeTrial);
    } catch (error) {
      logAppError("checkout_offer", error, { checkoutInterval });
      return null;
    }
  };
  const [monthly, yearly] = await Promise.all([
    load("monthly"),
    hasYearlyPrice() ? load("yearly") : Promise.resolve(null),
  ]);
  return { monthly, yearly };
}
