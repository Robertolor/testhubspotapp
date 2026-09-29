# Legal copy gaps — Method Data counsel

Public placeholders: https://testhubspotapp.vercel.app/privacy and https://testhubspotapp.vercel.app/terms  
Support: integrations@methoddata.com  
These pages are drafts. Counsel writes the published words. Engineering listed facts and gaps only.

HubSpot requires live Terms and Privacy URLs on the listing. HubSpot Developer Policy also expects a privacy policy that explains collection, use, processing, and user control of data. Stripe expects card data to stay on Stripe (PCI). Listing price must match published site copy: **$150/month**, 14-day trial, card required.

## What the app actually stores (facts for counsel)

| Category | What we store | Where |
|---|---|---|
| HubSpot account | Portal ID, hub domain, OAuth access/refresh tokens (encrypted), granted scopes | `hubspot_accounts` |
| Mindbody credentials (1.0) | Site ID, site API key (encrypted), staff username (plaintext), staff password (encrypted), Mindbody tokens (encrypted) | `mindbody_accounts` |
| Mindbody webhooks | Subscription ID, message signature key (encrypted), event IDs | `mindbody_webhook_subscriptions` |
| Customer CRM / studio data in transit | Contacts, deals, line items, and mapped custom properties as configured; webhook payloads (JSON) for HubSpot and Mindbody | Sync into the customer HubSpot portal; copies in `webhook_deliveries`, `entity_mappings`, `sync_runs`, `sync_events` |
| Billing | Stripe customer id, subscription id, price id, status, period end, cancel-at-period-end, billing email | `billing_subscriptions`; `tenants.trial_ends_at` is a cache of Stripe `trial_end` |
| Session | Signed session cookie after HubSpot install | Cookie, not a card |
| Card numbers | **Not stored.** Customers enter cards on Stripe Checkout / Customer Portal. The Billing page shows brand, last4, and expiry from Stripe. `scripts/billing-lab.ts` attaches Stripe **test tokens** only; that is not the product path. |

## Subprocessors to name (ops today)

Confirm legal names, regions, and DPA links. Do not invent extra vendors.

| Vendor | Role |
|---|---|
| HubSpot | CRM platform the customer authorizes; OAuth and CRM APIs |
| Mindbody | Studio platform the customer connects; API + optional Push webhooks |
| Stripe | Payments, Checkout, Customer Portal, invoices. We do not store PAN/CVC. |
| Vercel | App hosting |
| Supabase | Postgres tenant database |
| AWS | SQS + Lambda job queue when `SQS_QUEUE_URL` is set. In use for 1.0. |

## Gaps vs HubSpot Marketplace + Developer Policy

The current `/privacy` and `/terms` are enough to have a URL. They are **not** enough as finished legal.

Privacy still missing:

1. **Legal entity** — full company name, registered address, and who is controller vs processor. Pages say “MethodData”; confirm “Method Data” legal name.
2. **Controller / processor** — we process HubSpot and Mindbody customer data on the customer’s instructions; we are controller (or joint) for billing/account data. Not stated.
3. **Lawful basis / GDPR** — HubSpot expects an explanation of collection, use, processing, and user control. No lawful bases, no international transfer language (SCCs / DPF), no EU/UK representative.
4. **CCPA/CPRA** — no California rights, no “we do not sell” with the statutory meaning.
5. **Named subprocessors** — hosting/DB are generic. List the table above, with change-notice if counsel wants one.
6. **Retention periods** — “reasonable period” is not a period. Counsel should set days/months for tokens, webhook payloads, sync logs, billing rows after uninstall.
7. **Deletion / export** — uninstall + “email support” exists; no SLA, no what is deleted vs what Stripe/HubSpot keep.
8. **DPA** — no customer DPA URL or “available on request.” HubSpot has its own DPA; we still need ours for data we process.
9. **Security** — we encrypt secrets at rest; no incident-notification, no location of processing.
10. **Children** — not stated (B2B app).
11. **Cookies** — session cookie is mentioned; no cookie list / analytics (we do not currently add marketing pixels).
12. **Sensitive HubSpot data** — listing must not use sensitive-data scopes; privacy can say we do not request those scopes.

Terms still missing:

1. Governing law **and venue** (today: “laws of the United States” only).
2. Refunds, taxes, failed payments / dunning, and what happens if Stripe cannot charge after the 14-day trial.
3. Published price **$150/month** is now in Terms; keep it aligned with `/`, `/billing`, and `docs/LISTING.md`.
4. Stripe Terms of Service / Stripe as payment processor.
5. Limitation of liability still caps at USD $100, which is below one month of the offer. Counsel should set this.
6. No DPA incorporation, no order-of-precedence with the HubSpot Marketplace ToU (already linked).
7. Acceptable Use still points at HubSpot restricted industries in general terms; confirm it matches HubSpot AUP.

Setup guide (`/setup-guide`) already covers install, configure, use, disconnect, uninstall, and data left in HubSpot. Certification-level screenshots of the HubSpot scope screen are still a listing asset, not a legal gap.

## Stripe / PCI (do not describe the lab as the product)

Product path:

1. Customer clicks Start trial on `/billing`.
2. App creates a Stripe Checkout Session (`payment_method_collection: always`, `trial_period_days: 14`).
3. Customer enters the card on **Stripe-hosted Checkout**.
4. Stripe webhook `POST /api/webhooks/stripe` updates subscription status. Success is `invoice.paid` / subscription `trialing` then `active`, not by reading a card number.
5. Card changes go through Stripe Customer Portal. In-app cancel is cancel-at-period-end.

`scripts/billing-lab.ts` is a **manual test** that attaches Stripe test tokens (`tok_visa`, `tok_chargeCustomerFail`) so we can prove trial-end charge and dunning without Checkout. It must not be copied into the app and must never take a raw card number.

Privacy/terms should say: payments via Stripe; we do not store full card numbers; we may store last4/brand/expiry and Stripe ids.

## What counsel can leave for later

- Commercial Mindbody activation (no customer API keys) — 1.0.1. Until then, privacy must describe site API key + staff login.
- Durable queue / AWS as a subprocessor — production uses SQS + Lambda; name AWS in privacy.
- Live Stripe keys, `BILLING_ENFORCEMENT=true` on company production, and HubSpot listing submit — after the company domain and counsel sign-off (`docs/TEAM_1_0_NONDEV.md`).
