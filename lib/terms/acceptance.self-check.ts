import { createElement } from "react";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { decryptStoredText, isStoredCiphertext } from "@/lib/crypto/stored-text";
import { offerTermsFromPrice } from "@/lib/billing/checkout-offer";
import { siteNameFromSitesResponse } from "@/lib/mindbody/client";
import {
  buildTermsAcceptanceRow,
  checkTermsAcceptance,
  parseCheckoutRequest,
  parseTermsAcceptance,
  type TermsAcceptanceInput,
} from "./acceptance";
import {
  elementTextBlocks,
  getCurrentTerms,
  renderTermsText,
  sha256Hex,
  TERMS_DOWNLOAD_DIVIDER,
  termsDownloadText,
} from "./document";
import {
  buildAcceptanceWording,
  checkoutButtonLabel,
  formatTrialEndDate,
  isPlausibleTrialEndDate,
  STUDIO_NAME_FALLBACK,
  trialEndDateFrom,
  type CheckoutOfferTerms,
} from "./wording";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const savedKey = process.env.TOKEN_ENCRYPTION_KEY;
const savedEmail = process.env.NEXT_PUBLIC_SUPPORT_EMAIL;
process.env.TOKEN_ENCRYPTION_KEY = "terms-acceptance-self-check-key";
delete process.env.NEXT_PUBLIC_SUPPORT_EMAIL;

try {
  // --- The Terms text and its hash ---------------------------------------
  const terms = getCurrentTerms();
  assert(/^[0-9a-f]{64}$/.test(terms.sha256), "hash is SHA-256 hex");
  assert(terms.sha256 === sha256Hex(terms.text), "hash covers exactly the text");
  assert(renderTermsText() === terms.text, "text is deterministic");
  assert(terms.text.startsWith("1 About these terms\n\n"), "starts at section 1");
  assert(terms.text.includes("\n\n15 General terms and contact\n\n"), "has all 15 sections");
  assert(terms.text.includes("- Resell access to the App"), "list items are kept");
  assert(terms.text.includes("Support and notices: integrations@methoddata.com"), "line breaks and links keep their text");
  assert(terms.text.includes("Method Data (“we,”"), "space after the operator name renders");
  assert(terms.text.includes("Changes. We may update"), "space after Changes. renders");
  assert(!/\[object|undefined|NaN/.test(terms.text), "no stringified objects in the text");
  assert(terms.versionId.startsWith("1.0 (effective "), "version ID has version and effective date");

  process.env.NEXT_PUBLIC_SUPPORT_EMAIL = "legal@example.com";
  assert(sha256Hex(renderTermsText()) !== terms.sha256, "any change to the text changes the hash");
  delete process.env.NEXT_PUBLIC_SUPPORT_EMAIL;

  const download = termsDownloadText(terms, {
    appUrl: "https://example.com",
    downloadedAt: new Date("2026-10-21T12:00:00Z"),
  });
  const body = download.split(`\n${TERMS_DOWNLOAD_DIVIDER}\n\n`)[1];
  assert(body === terms.text && sha256Hex(body) === terms.sha256, "downloaded copy verifies against the hash");
  assert(download.includes(terms.sha256) && download.includes(terms.versionId), "download names its version and hash");

  const blocks = elementTextBlocks(
    createElement("div", null,
      createElement("p", null, "One ", createElement("strong", null, "two"), "  three"),
      createElement("p", null, "a", createElement("br"), "b"))
  );
  assert(blocks.join("|") === "One two three|a\nb", "inline text joins, blocks split, br breaks lines");

  // --- Wording ------------------------------------------------------------
  const monthly: CheckoutOfferTerms = { amountCents: 15_000, currency: "usd", interval: "month", trialDays: 14 };
  const yearly: CheckoutOfferTerms = { amountCents: 150_000, currency: "usd", interval: "year", trialDays: 14 };
  const returning: CheckoutOfferTerms = { ...monthly, trialDays: null };

  const trial = buildAcceptanceWording({ studioName: "Grit City Fitness", offer: monthly, trialEndDate: "2026-11-04" });
  assert(
    trial.termsCheckbox === "I agree to the Terms and the DPA on behalf of Grit City Fitness, and I’m authorized to do so.",
    "Terms box names the studio"
  );
  assert(
    trial.billingCheckbox === "After my free trial ends on November 4, 2026, charge my card $150 every month until I cancel.",
    `billing box states date and amount (got ${trial.billingCheckbox})`
  );
  assert(trial.button === "Agree and continue to checkout", "button label");
  assert(trial.summary[0] === "14-day free trial, then $150/month.", "summary leads with the trial and price");

  const fallback = buildAcceptanceWording({ studioName: "  ", offer: monthly, trialEndDate: "2026-11-04" });
  assert(fallback.termsCheckbox.includes(STUDIO_NAME_FALLBACK), "fallback when Mindbody isn't connected");

  const yearlyWording = buildAcceptanceWording({ studioName: null, offer: yearly, trialEndDate: "2026-11-04" });
  assert(yearlyWording.billingCheckbox.includes("$1,500 every year"), "yearly plan states the yearly price");
  assert(yearlyWording.summary.includes("Renews yearly until you cancel."), "yearly renewal");

  const noTrial = buildAcceptanceWording({ studioName: null, offer: returning, trialEndDate: "2026-11-04" });
  assert(!/trial/i.test(noTrial.billingCheckbox) && !/trial/i.test(noTrial.summary.join(" ")), "no trial wording without a trial");
  assert(noTrial.billingCheckbox === "Charge my card $150 today and every month after that until I cancel.", "no-trial billing box");

  assert(checkoutButtonLabel(monthly) === "Start 14-day trial — then $150/month", "button label from the offer");
  assert(checkoutButtonLabel({ ...returning, amountCents: 100 }) === "Subscribe — $1/month", "test price shows as is");
  assert(buildAcceptanceWording({ studioName: null, offer: { ...monthly, amountCents: 14_999 }, trialEndDate: "2026-11-04" })
    .billingCheckbox.includes("$149.99"), "cents shown when not whole dollars");

  assert(formatTrialEndDate("2026-11-04") === "November 4, 2026", "date format");
  assert(trialEndDateFrom(new Date(2026, 9, 21, 9, 0), 14) === "2026-11-04", "trial end is 14 days on, local time");
  const now = new Date("2026-10-21T23:30:00Z");
  assert(isPlausibleTrialEndDate("2026-11-04", now, 14), "UTC date accepted");
  assert(isPlausibleTrialEndDate("2026-11-05", now, 14), "a day ahead (east of UTC) accepted");
  assert(isPlausibleTrialEndDate("2026-11-03", now, 14), "a day behind (west of UTC) accepted");
  assert(!isPlausibleTrialEndDate("2026-11-07", now, 14), "a date further off is refused");
  assert(!isPlausibleTrialEndDate("2026-02-31", now, 14), "impossible dates are refused");

  // --- Request parsing and the server check -------------------------------
  const current = {
    termsVersionId: terms.versionId,
    termsSha256: terms.sha256,
    studioName: "Grit City Fitness" as string | null,
    offer: monthly,
    now: new Date("2026-10-21T15:00:00Z"),
  };
  const good: TermsAcceptanceInput = {
    termsVersionId: terms.versionId,
    termsSha256: terms.sha256,
    termsChecked: true,
    billingChecked: true,
    reachedEnd: false,
    trialEndDate: "2026-11-04",
    wording: trial,
  };
  const roundTrip = parseCheckoutRequest(JSON.parse(JSON.stringify({ interval: "yearly", acceptance: good })));
  assert(roundTrip.interval === "yearly" && roundTrip.acceptance?.termsSha256 === terms.sha256, "request parses");
  assert(parseCheckoutRequest(null).interval === "monthly" && !parseCheckoutRequest(null).acceptance, "empty body: no acceptance");
  assert(!parseTermsAcceptance({ ...good, termsSha256: "abc" }), "malformed hash: no acceptance");
  assert(!parseTermsAcceptance({ ...good, wording: { ...trial, summary: [] } }), "missing wording: no acceptance");
  assert(!parseTermsAcceptance({ ...good, wording: { ...trial, termsCheckbox: "x".repeat(5000) } }), "oversized text refused");
  assert(parseTermsAcceptance({ ...good, termsChecked: "true" })?.termsChecked === false, "only boolean true ticks a box");

  const accepted = checkTermsAcceptance(good, current);
  assert(accepted.ok, "current Terms, both boxes, wording as shown: accepted");
  assert(checkTermsAcceptance(good, current).ok, "reached_end false is never a reason to refuse");

  const refuse = (input: TermsAcceptanceInput | null, overrides: Partial<typeof current> = {}) => {
    const result = checkTermsAcceptance(input, { ...current, ...overrides });
    assert(!result.ok, "expected a refusal");
    return result;
  };
  assert(refuse(null).code === "terms_required", "no acceptance: refused");
  assert(refuse({ ...good, termsVersionId: "0.9 (effective earlier)" }).code === "terms_outdated", "old version refused");
  const outdated = refuse({ ...good, termsSha256: "0".repeat(64) });
  assert(outdated.code === "terms_outdated" && outdated.status === 409, "changed text refused with 409");
  assert(refuse({ ...good, billingChecked: false }).code === "boxes_unticked", "unticked billing box refused");
  assert(refuse({ ...good, termsChecked: false }).status === 400, "unticked Terms box refused");
  assert(refuse(good, { offer: { ...monthly, amountCents: 100 } }).code === "offer_changed", "price changed: refused");
  assert(refuse(good, { offer: returning }).code === "offer_changed", "trial no longer offered: refused");
  assert(refuse(good, { studioName: null }).code === "offer_changed", "studio name changed: refused");
  assert(refuse({ ...good, trialEndDate: "2026-12-01" }).code === "offer_changed", "implausible trial date refused");
  const forged = { ...good, wording: { ...trial, billingCheckbox: trial.billingCheckbox.replace("$150", "$15") } };
  assert(refuse(forged).code === "offer_changed", "edited wording refused");

  const noTrialAccepted = checkTermsAcceptance(
    { ...good, trialEndDate: "2026-11-04", wording: noTrial },
    { ...current, studioName: null, offer: returning }
  );
  assert(noTrialAccepted.ok && noTrialAccepted.acceptance.trialEndDate === null, "no trial: no trial date recorded");

  // --- The stored row -----------------------------------------------------
  assert(accepted.ok, "narrow");
  const row = buildTermsAcceptanceRow({
    tenantId: "4c1f7a52-61b5-4a37-9c3e-0d2f4b8e6a10",
    portalId: 123,
    acceptance: accepted.acceptance,
    termsVersionId: terms.versionId,
    termsSha256: terms.sha256,
    dpaVersionId: "1.0 (last updated x)",
    studioName: "Grit City Fitness",
    checkoutInterval: "monthly",
    stripePriceId: "price_test",
    offer: monthly,
    ipAddress: "203.0.113.7",
    userAgent: "Mozilla/5.0 " + "x".repeat(1000),
    appBuild: "local",
  });
  for (const column of ["studio_name_shown", "terms_checkbox_text", "ip_address"] as const) {
    assert(isStoredCiphertext(row[column] as string), `${column} is encrypted`);
  }
  assert(!JSON.stringify(row).includes("Grit City") && !JSON.stringify(row).includes("203.0.113.7"), "no plaintext studio name or IP");
  assert(decryptStoredText(row.terms_checkbox_text as string) === trial.termsCheckbox, "Terms box text decrypts exactly");
  assert(row.billing_checkbox_text === trial.billingCheckbox && row.button_text === trial.button, "exact wording stored");
  assert(row.summary_text === trial.summary.join("\n"), "summary stored");
  assert(row.terms_checked === true && row.billing_checked === true && row.reached_end === false, "box states and reached_end stored");
  assert(row.trial_end_date === "2026-11-04" && row.amount_cents === 15_000, "offer as shown stored");
  assert((row.user_agent as string).length === 512, "user agent capped");
  assert(!("payer_email" in row) && !("stripe_customer_id" in row), "Stripe details are linked later, not invented here");

  // --- Price and studio name sources --------------------------------------
  const price = (overrides: Record<string, unknown> = {}) =>
    ({ unit_amount: 15_000, currency: "usd", recurring: { interval: "month", interval_count: 1, usage_type: "licensed" }, ...overrides }) as never;
  assert(offerTermsFromPrice(price(), 14)?.amountCents === 15_000, "flat monthly price describes the offer");
  assert(offerTermsFromPrice(price({ recurring: { interval: "year", interval_count: 1 } }), null)?.interval === "year", "yearly price");
  assert(!offerTermsFromPrice(price({ recurring: { interval: "month", interval_count: 3 } }), 14), "every 3 months can't be described");
  assert(!offerTermsFromPrice(price({ recurring: { interval: "month", usage_type: "metered" } }), 14), "metered price can't be described");
  assert(!offerTermsFromPrice(price({ recurring: null }), 14), "one-time price refused");

  assert(siteNameFromSitesResponse({ Sites: [{ Id: 5, Name: "Other" }, { Id: -99, Name: " API Sandbox " }] }, -99) === "API Sandbox", "site name picked by ID");
  assert(siteNameFromSitesResponse({ Sites: [] }, -99) === null && siteNameFromSitesResponse(null, 1) === null, "no site: no name");

  // --- The migration keeps records apart from tenant deletion --------------
  const migrations = join(process.cwd(), "supabase/migrations");
  const file = readdirSync(migrations).find((name) => name.endsWith("_terms_acceptances.sql"));
  assert(file, "terms_acceptances migration exists");
  const sql = readFileSync(join(migrations, file), "utf8");
  assert(!/REFERENCES/i.test(sql), "no foreign key, so delete_tenant() can't cascade into it");
  assert(/ENABLE ROW LEVEL SECURITY/.test(sql) && /REVOKE ALL ON TABLE public\.terms_acceptances FROM anon/.test(sql), "RLS on, anon revoked");
  assert(/GRANT SELECT, INSERT, UPDATE ON TABLE public\.terms_acceptances TO service_role/.test(sql), "app can't delete");
  assert(/BEFORE UPDATE OR DELETE ON terms_acceptances/.test(sql) && /BEFORE TRUNCATE ON terms_acceptances/.test(sql), "append-only triggers");
  for (const name of readdirSync(migrations)) {
    const text = readFileSync(join(migrations, name), "utf8");
    const definition = /FUNCTION public\.delete_tenant[\s\S]*?\$\$;/.exec(text)?.[0];
    if (definition) {
      assert(!/terms_acceptances/.test(definition), `${name}: delete_tenant() must not touch terms_acceptances`);
    }
  }

  console.log("terms acceptance self-check passed");
} finally {
  if (savedKey === undefined) delete process.env.TOKEN_ENCRYPTION_KEY;
  else process.env.TOKEN_ENCRYPTION_KEY = savedKey;
  if (savedEmail === undefined) delete process.env.NEXT_PUBLIC_SUPPORT_EMAIL;
  else process.env.NEXT_PUBLIC_SUPPORT_EMAIL = savedEmail;
}
