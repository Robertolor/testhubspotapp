# Legal status and open items — MethodData Sync For Mindbody

Support: integrations@methoddata.com

## Source of the published legal text

The live pages use **Josh's v5 drafts** (Terms and Conditions, Privacy Policy, Data Processing Addendum, written for the name "MindLink"):

| Page | Code |
|---|---|
| `/terms` | `app/terms/page.tsx` |
| `/privacy` | `app/privacy/page.tsx` |
| `/dpa` | `app/dpa/page.tsx` |

Company facts that are still placeholders live in one file, `lib/legal.ts`. Fill each value once there and every page picks it up.

## Edits made on top of Josh's v5 (need Josh's sign-off)

1. **Name:** MindLink → **MethodData Sync For Mindbody** everywhere (`lib/brand.ts`).
2. **Support response (Terms §9):** "within one business day" → "within **three business days**".
3. **Data deletion (Privacy §6–7, Terms §5 and §10, DPA §11):**
   - New: **Delete my data** in Settings deletes everything the app stores right away and cancels the Stripe subscription immediately. Remaining trial or paid time is not refunded (Terms §5 now says so).
   - New: after an uninstall, the app deletes its stored data **7 days** after it detects the uninstall.
   - Kept: deletion by email request within 30 days, and within 90 days after the subscription ends as a backstop.
   - Terms §10: "Export requests must be made within 30 days after termination" → "before the information is deleted as described in this section", because data can now be gone 7 days after uninstall.
4. **Terms §1:** "By checking the box to accept these Terms at Stripe Checkout, or by installing or using the App" → "By installing or using the App, or by accepting these Terms at Stripe Checkout". The checkbox does not exist yet (see below).
5. **URL placeholders** filled with the app's own routes: `/terms`, `/privacy`, `/dpa`, and `/setup-guide` (the User Guide).

## Lines left out until they are true

Josh marked these as conditional. They are **not** on the live pages:

- Privacy §6 backup row ("Daily backups, overwritten on a rolling cycle of [NUMBER] days"). Add it back once the paid Supabase plan and backup retention are in place.
- DPA Annex 2: "Daily backups of the application database." Same condition.
- DPA Annex 2: "Multi-factor authentication on the accounts used to administer…". Add it back once MFA is on for Vercel, Supabase, AWS, HubSpot, and Stripe.

Josh's "[CONFIRM BEFORE PUBLICATION … MINDBODY API AGREEMENT]" notes are also not shown publicly. They are tracked below.

## Open items for Josh / the company

| Item | Where it shows | Status |
|---|---|---|
| Full legal entity name | `LEGAL_ENTITY` in `lib/legal.ts` | Open |
| Business contact address (5311 St. Albans Way was questioned) | `BUSINESS_ADDRESS` | Open |
| Effective date / last updated date | `TERMS_EFFECTIVE_DATE`, `LEGAL_LAST_UPDATED` | Open |
| Support days, hours, and time zone | `SUPPORT_HOURS` | Open |
| Countries where staff/contractors with production access are | `STAFF_ACCESS_COUNTRIES` (Privacy §5) | Open |
| **Mindbody API terms:** customers supply their own API key and staff login, and data is kept longer than 48 hours | Privacy §2, Terms §3 | **Open, may block the listing.** The 7-day deletion after uninstall helps but does not settle it. |
| Staff confidentiality agreements (DPA §4 says personnel are bound) | DPA §4 | Unknown, confirm |
| EU/UK representative | Not in v5 | Open (same issue as CLTCH) |
| Webhook payloads "deleted as soon as the delivery is processed" | Privacy §6 | The payload content is erased (redacted) when processed. An empty row is kept so the same event is not processed twice. Confirm the wording is acceptable. |

## On hold: Stripe Checkout Terms checkbox (since 14 Oct 2026)

Josh wants customers to accept the Terms at payment. Stripe Checkout can require an "I agree to the Terms" checkbox (`consent_collection.terms_of_service = "required"` in `lib/billing/checkout.ts`). The app can replace the checkbox wording to link to this app's `/terms` and `/dpa` (`custom_text.terms_of_service_acceptance`).

Stripe first needs **one account-wide Terms of Service URL** (Dashboard → Settings → Business → Public details), set in both live and test mode. That URL is only a default for Checkouts that don't set their own wording. Roberto asked his manager whether a general Method Data terms page exists to use as that default.

**Do not add the checkbox code until the account URL is set.** Stripe may reject the Checkout session without it. Until then, Terms §1 does not mention a checkbox.

## Incident response

See `docs/INCIDENT_RESPONSE.md` (app runbook) and the company plan (Google Doc "Data Breach Incident Response Plan", v1, 14 Oct 2026).

## What the app actually stores (facts)

| Category | What we store | Where |
|---|---|---|
| HubSpot account | Portal ID, hub domain (encrypted), OAuth access/refresh tokens (encrypted), granted scopes | `hubspot_accounts` |
| Mindbody credentials (1.0) | Site ID, site API key (encrypted), staff username (encrypted), staff password (encrypted), Mindbody tokens (encrypted) | `mindbody_accounts` |
| Mindbody webhooks | Subscription ID, message signature key (encrypted), event IDs | `mindbody_webhook_subscriptions` |
| Studio data in transit | Webhook payloads (encrypted until processed, then redacted); record id links; sync run logs | `webhook_deliveries`, `entity_mappings`, `sync_runs`, `sync_events`, `sync_errors` |
| Billing | Stripe customer/subscription/price ids, status, period end, cancel-at-period-end, billing email (encrypted) | `billing_subscriptions`; `tenants.trial_ends_at` caches Stripe `trial_end` |
| Session | Signed `mbs_session` cookie (7 days), `mbs_oauth_state` (10 minutes) | Cookies |
| Card numbers | **Not stored.** Cards are entered on Stripe Checkout / Customer Portal. The Billing page shows brand, last4, and expiry from Stripe. | — |

Deletion (`lib/tenant/delete.ts`) does three things, in order:

1. Removes the Mindbody webhook subscriptions.
2. Cancels Stripe immediately.
3. Runs `delete_tenant()` (`supabase/migrations/20261014120000_tenant_data_deletion.sql`). This deletes `webhook_deliveries` first, then the tenant row; every other table cascades from the tenant.

`stripe_events` keeps only Stripe event ids and types, no tenant data. Stripe keeps its own customer and invoice records under Stripe's retention.
