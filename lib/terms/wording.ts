/**
 * The Terms pop-up's summary, checkbox and button text (decisions 2 and 3 in
 * docs/tasks/billing-terms-acceptance.md). The dialog renders it, and the
 * checkout API rebuilds it to check that what the customer saw matches the
 * current offer before it records the acceptance, so it must stay free of
 * server-only imports.
 */

export type OfferInterval = "month" | "year";

/** What the customer is about to buy, from the Stripe price and trial config. */
export interface CheckoutOfferTerms {
  amountCents: number;
  currency: string;
  interval: OfferInterval;
  /** null when this checkout has no trial (returning customers). */
  trialDays: number | null;
}

export interface AcceptanceWording {
  summary: string[];
  termsCheckbox: string;
  billingCheckbox: string;
  button: string;
}

export const STUDIO_NAME_FALLBACK =
  "the business that uses this HubSpot account";
export const ACCEPT_BUTTON_LABEL = "Agree and continue to checkout";

const DAY_MS = 24 * 60 * 60 * 1000;

export function formatOfferAmount(amountCents: number, currency: string): string {
  const digits = amountCents % 100 === 0 ? 0 : 2;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(amountCents / 100);
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * The calendar day (YYYY-MM-DD) a trial starting now ends, in this runtime's
 * time zone: the browser's for the dialog, which is the date Stripe Checkout
 * shows too. Stripe ends the trial trialDays × 24 hours after checkout.
 */
export function trialEndDateFrom(now: Date, trialDays: number): string {
  const end = new Date(now.getTime() + trialDays * DAY_MS);
  return `${end.getFullYear()}-${pad(end.getMonth() + 1)}-${pad(end.getDate())}`;
}

function parseIsoDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  );
  const roundTrip = `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
  return roundTrip === value ? date : null;
}

/** "November 4, 2026", the same on the server and in any browser. */
export function formatTrialEndDate(isoDate: string): string {
  const date = parseIsoDate(isoDate);
  if (!date) throw new Error(`Invalid trial end date: ${isoDate}`);
  return date.toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

/**
 * The server can't see the browser's time zone, so it accepts any date within
 * a day of the UTC date: every time zone from UTC-12 to UTC+14 falls in that range.
 */
export function isPlausibleTrialEndDate(
  isoDate: string,
  now: Date,
  trialDays: number
): boolean {
  const shown = parseIsoDate(isoDate);
  if (!shown) return false;
  const end = new Date(now.getTime() + trialDays * DAY_MS);
  const utcEnd = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate());
  return Math.abs(shown.getTime() - utcEnd) <= DAY_MS;
}

function intervalWords(interval: OfferInterval) {
  return interval === "year"
    ? { unit: "year", every: "every year", renews: "yearly" }
    : { unit: "month", every: "every month", renews: "monthly" };
}

export function checkoutButtonLabel(offer: CheckoutOfferTerms): string {
  const price = `${formatOfferAmount(offer.amountCents, offer.currency)}/${intervalWords(offer.interval).unit}`;
  return offer.trialDays
    ? `Start ${offer.trialDays}-day trial — then ${price}`
    : `Subscribe — ${price}`;
}

/**
 * Builds the pop-up text for one offer. trialEndDate (YYYY-MM-DD) is required
 * when the offer has a trial and ignored otherwise.
 */
export function buildAcceptanceWording(input: {
  studioName: string | null;
  offer: CheckoutOfferTerms;
  trialEndDate: string | null;
}): AcceptanceWording {
  const { offer } = input;
  const amount = formatOfferAmount(offer.amountCents, offer.currency);
  const words = intervalWords(offer.interval);
  const studio = input.studioName?.trim() || STUDIO_NAME_FALLBACK;
  const termsCheckbox = `I agree to the Terms and the DPA on behalf of ${studio}, and I’m authorized to do so.`;

  if (offer.trialDays) {
    if (!input.trialEndDate) {
      throw new Error("A trial offer needs the trial end date");
    }
    return {
      summary: [
        `${offer.trialDays}-day free trial, then ${amount}/${words.unit}.`,
        `Renews ${words.renews} until you cancel.`,
        "Cancel any time on the Billing page.",
        "If you cancel, access continues to the end of the trial or paid period.",
      ],
      termsCheckbox,
      billingCheckbox: `After my free trial ends on ${formatTrialEndDate(input.trialEndDate)}, charge my card ${amount} ${words.every} until I cancel.`,
      button: ACCEPT_BUTTON_LABEL,
    };
  }

  return {
    summary: [
      `${amount}/${words.unit}, charged today.`,
      `Renews ${words.renews} until you cancel.`,
      "Cancel any time on the Billing page.",
      "If you cancel, access continues to the end of the paid period.",
    ],
    termsCheckbox,
    billingCheckbox: `Charge my card ${amount} today and ${words.every} after that until I cancel.`,
    button: ACCEPT_BUTTON_LABEL,
  };
}

export function sameWording(a: AcceptanceWording, b: AcceptanceWording): boolean {
  return (
    a.termsCheckbox === b.termsCheckbox &&
    a.billingCheckbox === b.billingCheckbox &&
    a.button === b.button &&
    a.summary.length === b.summary.length &&
    a.summary.every((line, index) => line === b.summary[index])
  );
}
