import type { BillingInterval } from "@/lib/billing/config";
import { encryptStoredText } from "@/lib/crypto/stored-text";
import {
  buildAcceptanceWording,
  isPlausibleTrialEndDate,
  sameWording,
  type AcceptanceWording,
  type CheckoutOfferTerms,
} from "./wording";

/** What the pop-up sends with "Agree and continue to checkout". */
export interface TermsAcceptanceInput {
  termsVersionId: string;
  termsSha256: string;
  termsChecked: boolean;
  billingChecked: boolean;
  /** The end of the Terms scrolled into view. Recorded, never required. */
  reachedEnd: boolean;
  /** YYYY-MM-DD in the browser's time zone; null when the offer has no trial. */
  trialEndDate: string | null;
  wording: AcceptanceWording;
}

export type AcceptanceErrorCode =
  | "terms_required"
  | "terms_outdated"
  | "boxes_unticked"
  | "offer_changed";

export type AcceptanceCheck =
  | { ok: true; acceptance: TermsAcceptanceInput }
  | { ok: false; status: 400 | 409; code: AcceptanceErrorCode; error: string };

const MAX_TEXT_LENGTH = 1000;
const MAX_SUMMARY_LINES = 10;

function boundedText(value: unknown, max = MAX_TEXT_LENGTH): string | null {
  return typeof value === "string" && value.length > 0 && value.length <= max
    ? value
    : null;
}

function parseWording(value: unknown): AcceptanceWording | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const summary = raw.summary;
  if (
    !Array.isArray(summary) ||
    summary.length === 0 ||
    summary.length > MAX_SUMMARY_LINES ||
    !summary.every((line) => boundedText(line) !== null)
  ) {
    return null;
  }
  const termsCheckbox = boundedText(raw.termsCheckbox);
  const billingCheckbox = boundedText(raw.billingCheckbox);
  const button = boundedText(raw.button, 200);
  if (!termsCheckbox || !billingCheckbox || !button) return null;
  return { summary: summary as string[], termsCheckbox, billingCheckbox, button };
}

/** Anything malformed counts as no acceptance, which the checkout API refuses. */
export function parseTermsAcceptance(value: unknown): TermsAcceptanceInput | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const termsVersionId = boundedText(raw.termsVersionId, 200);
  const termsSha256 =
    typeof raw.termsSha256 === "string" && /^[0-9a-f]{64}$/.test(raw.termsSha256)
      ? raw.termsSha256
      : null;
  const wording = parseWording(raw.wording);
  const trialEndDate =
    raw.trialEndDate == null ? null : boundedText(raw.trialEndDate, 10);
  if (!termsVersionId || !termsSha256 || !wording) return null;
  if (raw.trialEndDate != null && !trialEndDate) return null;
  return {
    termsVersionId,
    termsSha256,
    termsChecked: raw.termsChecked === true,
    billingChecked: raw.billingChecked === true,
    reachedEnd: raw.reachedEnd === true,
    trialEndDate,
    wording,
  };
}

export function parseCheckoutRequest(body: unknown): {
  interval: BillingInterval;
  acceptance: TermsAcceptanceInput | null;
} {
  const raw =
    body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  return {
    interval: raw.interval === "yearly" ? "yearly" : "monthly",
    acceptance: parseTermsAcceptance(raw.acceptance),
  };
}

/**
 * Accepts only the current Terms with both boxes ticked, and only when the
 * wording the customer saw is exactly what the current offer, studio name and
 * trial produce now. Anything else means the page is out of date.
 */
export function checkTermsAcceptance(
  acceptance: TermsAcceptanceInput | null,
  current: {
    termsVersionId: string;
    termsSha256: string;
    studioName: string | null;
    offer: CheckoutOfferTerms;
    now: Date;
  }
): AcceptanceCheck {
  if (!acceptance) {
    return {
      ok: false,
      status: 400,
      code: "terms_required",
      error: "Review and accept the Terms before checkout.",
    };
  }
  if (
    acceptance.termsVersionId !== current.termsVersionId ||
    acceptance.termsSha256 !== current.termsSha256
  ) {
    return {
      ok: false,
      status: 409,
      code: "terms_outdated",
      error: "The Terms changed since this page loaded. Review them again to continue.",
    };
  }
  if (!acceptance.termsChecked || !acceptance.billingChecked) {
    return {
      ok: false,
      status: 400,
      code: "boxes_unticked",
      error: "Tick both boxes to continue.",
    };
  }

  const offerChanged: AcceptanceCheck = {
    ok: false,
    status: 409,
    code: "offer_changed",
    error:
      "The price, trial or studio name changed since this page loaded. Review the updated details to continue.",
  };
  const trialDays = current.offer.trialDays;
  const trialEndDate = trialDays ? acceptance.trialEndDate : null;
  if (
    trialDays &&
    (!trialEndDate ||
      !isPlausibleTrialEndDate(trialEndDate, current.now, trialDays))
  ) {
    return offerChanged;
  }
  const expected = buildAcceptanceWording({
    studioName: current.studioName,
    offer: current.offer,
    trialEndDate,
  });
  if (!sameWording(expected, acceptance.wording)) return offerChanged;

  return { ok: true, acceptance: { ...acceptance, trialEndDate } };
}

/** "production:1a2b3c4d5e6f" on Vercel, "local" elsewhere. */
export function appBuildLabel(env: NodeJS.ProcessEnv = process.env): string {
  const where = env.VERCEL_ENV?.trim() || "local";
  const sha = env.VERCEL_GIT_COMMIT_SHA?.trim();
  return sha ? `${where}:${sha.slice(0, 12)}` : where;
}

export interface TermsAcceptanceRecordInput {
  tenantId: string;
  portalId: number;
  acceptance: TermsAcceptanceInput;
  termsVersionId: string;
  termsSha256: string;
  dpaVersionId: string;
  studioName: string | null;
  checkoutInterval: BillingInterval;
  stripePriceId: string;
  offer: CheckoutOfferTerms;
  ipAddress: string | null;
  userAgent: string | null;
  appBuild: string;
}

/**
 * The terms_acceptances row. The studio name, the checkbox text that contains
 * it and the IP address are encrypted like other customer data; the Stripe
 * columns are filled in later (lib/terms/record.ts).
 */
export function buildTermsAcceptanceRow(
  input: TermsAcceptanceRecordInput
): Record<string, string | number | boolean | null> {
  const { acceptance, offer } = input;
  return {
    tenant_id: input.tenantId,
    portal_id: input.portalId,
    terms_version_id: input.termsVersionId,
    terms_sha256: input.termsSha256,
    dpa_version_id: input.dpaVersionId,
    studio_name_shown: encryptStoredText(input.studioName),
    summary_text: acceptance.wording.summary.join("\n"),
    terms_checkbox_text: encryptStoredText(acceptance.wording.termsCheckbox),
    billing_checkbox_text: acceptance.wording.billingCheckbox,
    button_text: acceptance.wording.button,
    terms_checked: acceptance.termsChecked,
    billing_checked: acceptance.billingChecked,
    reached_end: acceptance.reachedEnd,
    checkout_interval: input.checkoutInterval,
    stripe_price_id: input.stripePriceId,
    amount_cents: offer.amountCents,
    currency: offer.currency,
    billing_interval: offer.interval,
    trial_days: offer.trialDays,
    trial_end_date: acceptance.trialEndDate,
    ip_address: encryptStoredText(input.ipAddress),
    user_agent: input.userAgent?.slice(0, 512) || null,
    app_build: input.appBuild,
  };
}
