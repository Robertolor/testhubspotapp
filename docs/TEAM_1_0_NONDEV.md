# MethodData Sync For Mindbody 1.0 — what the team still has to do

**Audience:** Method Data ops, legal, finance, HubSpot marketplace owner.  
**Not this doc:** application feature work. Engineering freeze for 1.0 is in place except cutover/config.  
**Support:** `integrations@methoddata.com`  
**Draft legal pages (not counsel-approved):** `/privacy`, `/terms`  
**Listing paste pack:** `docs/LISTING.md`  
**Counsel gap list:** `docs/LEGAL_GAPS.md`  
**Company host cutover (env names):** `docs/COMPANY_CUTOVER.md`

Personal Vercel `https://testhubspotapp.vercel.app` (Roberto’s account) is a **sandbox**. Do not put customers, live Stripe, or the Marketplace listing on it.

---

## What 1.0 actually is

A HubSpot marketplace app. Customer installs with HubSpot OAuth, connects **one Mindbody site** (Site ID + API key + staff login), maps fields, and syncs:

| Data | Direction |
|---|---|
| Contacts (Mindbody clients) | Both ways, when Settings is **Both ways**. Same mapping table both directions. Read-only Mindbody fields (balance, ids, visit counts) are not written back. |
| Sales, contracts, appointments, visits, line items | **Mindbody → HubSpot only.** HubSpot deals do not create Mindbody POS. |

Price to publish everywhere: **$150/month per HubSpot portal**, **14-day trial**, **card required**, billed in-app via Stripe. Cancel in-app keeps access until period end.

**1.0.1 (do not block this list):** commercial Mindbody activation (no customer API keys).

---

## Ordered so we do not paint ourselves into a corner

Do these in order. Stripe live and HubSpot submit are last.

1. Legal entity + counsel privacy/terms (can start now, in parallel with hosting).
2. Company domain.
3. Company Vercel project on that domain.
4. Company HubSpot developer app pointed at that domain.
5. Company AWS (or keep current SQS/Lambda but retarget the new URL) + Supabase decision.
6. Mindbody **live** Public API access (not site `-99`).
7. Stripe **live** (not test) + new Price + webhook on the company URL.
8. Turn on `BILLING_ENFORCEMENT` only after live Checkout works.
9. Listing screenshots, AUP, HubSpot listing fields.
10. Submit HubSpot Marketplace **only after** 1–9.

---

## 1. Legal / terms / privacy

`/privacy` and `/terms` exist so HubSpot has URLs. They are **drafts**. Counsel must rewrite and we publish on the **company domain**.

### Privacy — still missing

1. Full legal entity name, registered address, and who is controller vs processor. Pages say “MethodData”; confirm “Method Data.”
2. We process HubSpot/Mindbody data on the customer’s instructions; we are controller (or joint) for billing/account data. Not stated.
3. GDPR: lawful bases, international transfers (SCCs / DPF), EU/UK representative, user rights.
4. CCPA/CPRA: California rights; “do not sell” in the statutory sense.
5. Named subprocessors with legal names, regions, DPA links, and how we announce changes.
6. Retention periods: done in Josh's v5 plus the deletion feature (Delete my data in Settings; automatic deletion 7 days after uninstall; email request within 30 days; 90-day backstop).
7. Deletion/export: done (see 6). Support first response: three business days.
8. Customer DPA URL or “available on request.”
9. Security + incident notification + location of processing: in Josh's v5 (Privacy §5, DPA §7, Annex 2–3). App runbook: `docs/INCIDENT_RESPONSE.md`.
10. Children (B2B: not directed at children).
11. Cookies: session cookie only today; no marketing pixels unless someone adds them.
12. We do not request HubSpot sensitive-data scopes; privacy can say that.

### Terms — still missing

1. Governing law **and venue** (today: “laws of the United States” only).
2. Refunds, taxes, failed payments / dunning, what happens if Stripe cannot charge after the trial.
3. Keep published price **$150/month** aligned with home, `/billing`, listing, and Stripe live Price.
4. Stripe as payment processor; link Stripe’s terms.
5. Limitation of liability today caps at **USD $100** (below one month). Counsel must reset.
6. DPA incorporation; order of precedence with HubSpot Marketplace ToU.
7. Acceptable use aligned with HubSpot AUP / restricted industries.

### Facts counsel can rely on (what we store)

| Category | What | Where |
|---|---|---|
| HubSpot | Portal ID, hub domain, OAuth tokens (encrypted), scopes | `hubspot_accounts` |
| Mindbody (1.0) | Site ID, site API key (encrypted), staff username (plaintext), staff password (encrypted), tokens (encrypted) | `mindbody_accounts` |
| Webhooks | Subscription id, message signature key (encrypted), event ids, JSON payloads | `mindbody_webhook_subscriptions`, `webhook_deliveries` |
| Sync | Contact/deal/line-item mappings, run logs | `field_mappings`, `entity_mappings`, `sync_runs`, `sync_events` |
| Billing | Stripe customer/subscription/price ids, status, period end, cancel-at-period-end, billing email | `billing_subscriptions` |
| Cards | **Not stored.** Checkout and Portal are Stripe-hosted. App may show brand, last4, expiry from Stripe. | Stripe |

### Subprocessors to name

| Vendor | Role |
|---|---|
| HubSpot | CRM the customer authorizes |
| Mindbody | Studio platform the customer connects |
| Stripe | Payments (no PAN/CVC in our DB) |
| Vercel | App hosting |
| Supabase | Postgres |
| AWS | SQS + Lambda job queue (in use for 1.0) |

---

## 2. Domain

Production hostname: `https://syncformindbody.methoddata.com`. Then:

1. DNS at the registrar → Vercel.
2. HTTPS (Vercel certificate).
3. That origin becomes **every** public URL: app, privacy, terms, setup guide, billing, OAuth redirect, Stripe webhook, HubSpot CRM webhook, Mindbody Push target.
4. Do not leave listing URLs on `testhubspotapp.vercel.app`.

---

## 3. Company Vercel

1. Method Data Vercel **team** (not Roberto’s personal account).
2. Import GitHub `Robertolor/testhubspotapp` (or a company fork). Framework Next.js, production branch `main`.
3. Copy env **names** from `docs/COMPANY_CUTOVER.md`. Copy **values** from `.env.local` / current Vercel, then **rotate** anything that lived only on the personal sandbox if security asks.
4. Set `NEXT_PUBLIC_APP_URL` to the company domain (no trailing slash).
5. Set `NEXT_PUBLIC_SUPPORT_EMAIL=integrations@methoddata.com`.
6. Keep `BILLING_ENFORCEMENT=false` until live Stripe Checkout is proven.
7. Production + Preview both need the same secrets (or Preview stays test Stripe until cutover).

Do not keep serving customers from `testhubspotapp.vercel.app`.

---

## 4. Company HubSpot app + Marketplace

Create a **new** public app in the **company** HubSpot developer account. Do not reuse the personal app’s client id/secret on company production.

1. Redirect: `https://<company-domain>/api/oauth/hubspot/callback`
2. Scopes (from `lib/hubspot/config.ts`):  
   `oauth`, contacts/deals/line_items read+write, contacts/deals schemas read+write, line_items schemas **read only**.
3. CRM webhooks: `https://<company-domain>/api/webhooks/hubspot`
4. Put `HUBSPOT_CLIENT_ID`, `HUBSPOT_CLIENT_SECRET`, `HUBSPOT_APP_ID` on company Vercel.
5. **Distribution → sign Acceptable Use Policy** (blocks listing if unsigned).
6. Marketplace listing: paste `docs/LISTING.md` (name **MethodData Sync For Mindbody**, tagline, descriptions, **$150/month** pricing, support email).
7. Screenshots (PNG, ~1280px+, **no real customer PII**): home/install, setup, settings, field mappings, Reports list, one completed run. App icon 800×800.
8. HubSpot may ask for several real customer installs before or after review. Plan who those portals are **after** live billing is ready.
9. Do **not** submit the listing until company domain, counsel legal, and Stripe **live** are in place.

---

## 5. Stripe — leave TEST, then go live (not sandbox)

Today: Stripe **TEST** Price `price_1UFu74BeZNt801cOQjOcjN1U`, $150/month, 14-day trial, card required, webhook on the sandbox URL. Cards never touch our servers.

### Before Marketplace review, finance/ops must

1. Stripe account in **live** mode; business verification complete.
2. Live Product + Price **$150/month**, same trial rules (14 days, card required).
3. Live Customer Portal (card update, cancel at period end).
4. Webhook `https://<company-domain>/api/webhooks/stripe` for checkout, subscription, and invoice events. New `STRIPE_WEBHOOK_SECRET`.
5. Vercel live: `STRIPE_SECRET_KEY=sk_live_…`, `STRIPE_PRICE_ID_MONTHLY=<live price id>`, `STRIPE_WEBHOOK_SECRET`.
6. Tax (Stripe Tax / manual) if finance requires it.
7. Failed-payment / dunning behavior agreed with counsel (terms must match).
8. Prove one live Checkout + webhook `invoice.paid` / `trialing` on a Method Data card, then cancel-at-period-end.
9. Only then set `BILLING_ENFORCEMENT=true` on company Production.
10. Never put live keys on the personal Vercel project. Never describe `scripts/billing-lab.ts` as the product (test tokens only).

HubSpot reviewers installing the listing will hit **live** Checkout. Test-mode Stripe is not Marketplace-ready.

---

## 6. Mindbody (live, not sandbox)

1. Mindbody developer account approved for **live** Public API (site `-99` is not a customer site).
2. Confirm the developer API key used in Vercel/Lambda is the live key.
3. 1.0 still collects **customer** Site ID + API key + staff login. Privacy/terms must describe that. Activation-link onboarding is 1.0.1.
4. After the company URL exists, reconnect Settings so Mindbody Push points at `https://<company-domain>/…`.
5. Sandbox Push webhooks are unreliable; validate Push on a live site when you have one.

---

## 7. AWS queue + Supabase

SQS + Lambda **are** in 1.0 (jobs are not inline on Vercel). Current stack is sandbox AWS account `058264259194`, queue `hubspot-sync-sbx-jobs`, worker `hubspot-sync-sbx-worker`.

Team needs to decide:

1. Keep this AWS account for company production, or deploy a company stack (`infra/sam/`).
2. `TOKEN_ENCRYPTION_KEY` on Lambda **must match** Vercel or tenant tokens will not decrypt.
3. After domain cutover, Lambda `NEXT_PUBLIC_APP_URL` / `MINDBODY_WEBHOOK_APP_URL` must be the company host (`infra/sam/deploy-sandbox.ps1` reads `.env.local`).
4. Sender IAM user keys (`hubspot-sync-sbx-app-sender`) on Vercel: `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION=us-east-1`, `SQS_QUEUE_URL`.

Supabase production is MindBodyHS (`raaodxafbbqbwfwduhap`, Oregon, Free plan); `irgvmgaxmrvkckzeyehh` is the sandbox. Still to do: confirm migrations are applied, paid plan / backups if we are going live, and that the keepalive job runs so the project does not pause. See `docs/NEW_SUPABASE.md`.

---

## 8. Support, email, and people

1. Who owns `integrations@methoddata.com`? HubSpot listing and in-app support use it. Promised first response: three business days (support hours still open in `lib/legal.ts`).
2. Who is Marketplace listing owner (HubSpot developer account)?
3. Who is Stripe live owner (finance)?
4. Who is Vercel/DNS owner?
5. Who signs HubSpot AUP (authorized signer)?
6. Who is counsel of record for privacy/terms/DPA?

---

## 9. Easy to miss

- [ ] Rotate OAuth, Stripe, token-encryption, and session secrets when leaving the personal sandbox.
- [x] HubSpot app uninstall vs in-app cancel (cancel at period end; uninstall stops sync and deletes stored data after 7 days; Delete my data cancels immediately with no refund).
- [ ] Test Sync is capped at 20 records; large historical backfill is not a listing promise.
- [ ] Do not advertise “full two-way sync.” Contacts yes; purchases no.
- [ ] No real customer PII in listing screenshots.
- [ ] Status page if counsel promises one. Incident process: company plan (Google Doc) + `docs/INCIDENT_RESPONSE.md`; fill in contacts.
- [ ] Insurance / DPA / HubSpot partner requirements if sales asks.
- [ ] Apple/Google are irrelevant; this is HubSpot Marketplace only.
- [ ] leftover `MINDBODY_LOCKDOWN_*` env is **not** required for 1.0. Delete it on company production if Grit City is not a tenant. Do not leave a live studio silently capture-only by accident.
- [ ] Contact reverse is **not** pin-gated anymore. Direction is the Settings toggle (Mindbody → HubSpot, HubSpot → Mindbody, or Both ways).

---

## 10. Definition of done (then submit)

| Gate | Done when |
|---|---|
| Legal | Counsel-approved `/privacy` and `/terms` live on the company domain; DPA path agreed |
| Domain + Vercel | Company team, company hostname, env complete, install works |
| HubSpot | Company public app, redirect + webhooks on that host, AUP signed, listing copy + screenshots staged |
| Stripe | Live keys, live $150 Price, live webhook, one successful live trial Checkout |
| Billing flag | `BILLING_ENFORCEMENT=true` only after that Checkout |
| Mindbody | Live API key; a non-sandbox site can connect |
| Queue | Lambda URL and encryption key match company Vercel |
| Submit | HubSpot Ecosystem Quality review — **last** |

Until those gates, do **not** submit the listing, do **not** point customers at `testhubspotapp.vercel.app`, and do **not** put `sk_live_` on the personal Vercel project.
