/**
 * Company facts used by /terms, /privacy, and /dpa (Josh's v5 drafts).
 * Bracketed values are still open with Josh; see docs/LEGAL_GAPS.md.
 * Fill each once here and every legal page picks it up.
 */
export const LEGAL_ENTITY = "Method Data LLC";
export const LEGAL_OPERATOR = `${LEGAL_ENTITY}, doing business as Method Data`;
export const BUSINESS_ADDRESS = "5311 St. Albans Way, Baltimore, Maryland 21212, USA";
export const TERMS_EFFECTIVE_DATE = "[EFFECTIVE DATE]";
export const LEGAL_LAST_UPDATED = "[LAST UPDATED DATE]";
export const SUPPORT_HOURS = "between 8:00 a.m. and 5:00 p.m. Eastern Time";
export const STAFF_ACCESS_COUNTRIES = "the United States, South Africa, and Spain";

/** First-response target for support email (was one business day in Josh's v5). */
export const SUPPORT_FIRST_RESPONSE = "three business days";

/**
 * Bump TERMS_VERSION whenever the Terms text changes (components/legal/terms-content.tsx).
 * The version ID is recorded with every acceptance, and the checkout API refuses
 * an acceptance of any other ID, so filling in the effective date also counts as
 * a new version.
 */
export const TERMS_VERSION = "1.0";
export const TERMS_VERSION_ID = `${TERMS_VERSION} (effective ${TERMS_EFFECTIVE_DATE})`;
export const TERMS_VERSION_LINE = `Version ${TERMS_VERSION} · Effective date ${TERMS_EFFECTIVE_DATE}`;

/** The DPA is accepted together with the Terms; its version is recorded too. */
export const DPA_VERSION = "1.0";
export const DPA_VERSION_ID = `${DPA_VERSION} (last updated ${LEGAL_LAST_UPDATED})`;
export const DPA_VERSION_LINE = `Version ${DPA_VERSION} · Last updated ${LEGAL_LAST_UPDATED}`;
