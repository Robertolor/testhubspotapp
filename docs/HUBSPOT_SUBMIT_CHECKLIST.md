# 1.0 HubSpot submission — manager review note

**App:** MethodData Sync For Mindbody  
**Staging URL:** https://syncformindbody.methoddata.com  
**Privacy:** https://syncformindbody.methoddata.com/privacy  
**Terms:** https://syncformindbody.methoddata.com/terms  
**Support:** integrations@methoddata.com

Counsel draft list: `docs/LEGAL_GAPS.md`. Do not treat `/privacy` or `/terms` as finished legal.

## What 1.0 is

A HubSpot marketplace app that syncs Mindbody clients/sales/contracts (and related deals/line items) into HubSpot. Customers install via HubSpot OAuth, connect a Mindbody site, configure sync settings, and use Test Sync + Reports to validate.

## What works today (validated on staging)

- HubSpot OAuth install → setup → settings
- Mindbody connect (Site ID + API key + staff login — 1.0 model)
- Contact Test Sync (Mindbody → HubSpot)
- Deal Test Sync (sales/contracts/appointments/visits) + line items when present
- Field mappings + deal pipeline stage mappings
- Reports / sync run details
- Webhook receiver + subscription plumbing (Mindbody sandbox Push is unreliable; not a 1.0 blocker)

## Explicitly deferred (not in 1.0)

| Item | When |
|---|---|
| Durable job queue (Inngest/SQS/etc.) for 1000s of records | After 1.0 |
| WAF + API gateway (Vercel WAF / Cloudflare for the app; AWS API Gateway + AWS WAF for the Lambda worker) | After 1.0 |
| Commercial Mindbody onboarding (site activation; no customer API keys) | 1.0.1 |
| Relying on Mindbody sandbox UI webhooks for E2E proof | Live site / Mindbody Support |

## Risks / honest caveats for manager

1. **Bulk backfill** — without a queue, large historical syncs can time out on Vercel; Test Sync is capped (~20 records).
2. **Mindbody credentials** — 1.0 still asks customers for site API key + staff login; marketplace-ideal model is activation-link only (1.0.1).
3. **Sandbox webhooks** — may not fire; production validation should use a live activated site or Test Sync.
4. **Listing is manual** — product is ready to freeze; submission still needs HubSpot portal assets (screenshots, AUP, listing fields).
5. **Legal copy** — `/privacy` and `/terms` are placeholders. Method Data counsel fills gaps in `docs/LEGAL_GAPS.md` before submit.
6. **Billing gating** — keep `BILLING_ENFORCEMENT` off on production until we say so. Stripe stays in **test** mode until we switch live keys.

## Recommendation

Freeze **1.0 feature scope**, finish listing assets and counsel legal copy, and keep Stripe in **test** mode. Do **not** submit the HubSpot listing, put live Stripe keys in Vercel, or set `BILLING_ENFORCEMENT` on production until we say so.

---

# Ordered todo — push to HubSpot Marketplace

Do these in order. Most are HubSpot portal / ops, not code.

### Stripe TEST offer (sandbox only)

- [x] Ran `npm run stripe:ensure-test-offer` — Price `price_1UFu74BeZNt801cOQjOcjN1U` ($150/month TEST)
- [x] Set Vercel Production `STRIPE_PRICE_ID_MONTHLY` to `price_1UFu74BeZNt801cOQjOcjN1U`
- [ ] Add the same Price on Vercel **Preview** (CLI cannot set all-Preview without a branch prompt). Production (`testhubspotapp.vercel.app`) is set.
- [x] Stripe TEST webhook `https://testhubspotapp.vercel.app/api/webhooks/stripe` has checkout + subscription + invoice events
- [x] Customer Portal cancel is at period end
- [x] Do **not** set `BILLING_ENFORCEMENT=true` on production
- [x] Do **not** put live Stripe keys in Vercel until we say so
- Product cards: Stripe Checkout / Customer Portal only. `scripts/billing-lab.ts` is a test-token lab, not the app.

### A. Pre-flight (15–30 min)

1. [ ] Confirm privacy page shows support email after Vercel redeploy: https://syncformindbody.methoddata.com/privacy  
2. [ ] Confirm install still works: Install with HubSpot → lands on `/setup`  
3. [ ] Smoke: Test Sync **contacts** alone → Reports OK  
4. [ ] Smoke: Test Sync **deals** alone (not parallel) → Reports completes (not stuck `running`)  
5. [ ] Confirm Vercel has `HUBSPOT_APP_ID`, OAuth client id/secret, redirect matches production URL  

### B. HubSpot developer app

6. [ ] Open HubSpot **developer account** → your public app  
7. [ ] Redirect URL = `https://syncformindbody.methoddata.com/api/oauth/hubspot/callback`  
8. [ ] Scopes match app needs (contacts/deals/line items read+write + schemas as in `lib/hubspot/config.ts`)  
9. [ ] **Distribution** → sign **Acceptable Use Policy**  

### C. Listing assets (you create / upload)

10. [ ] Capture screenshots (PNG, ~1280px+, no real customer PII):  
    - Home / install  
    - Setup  
    - Settings (Mindbody + sync toggles)  
    - Field mappings (optional but recommended)  
    - Reports list  
    - One completed run detail  
11. [ ] App icon 800×800 (if not already uploaded)  

### D. Create / fill Marketplace listing

Path: HubSpot developer account → **Marketplace → App Listings** → create/open listing  

12. [ ] **Listing info** name, tagline, category (copy in `docs/LISTING.md`)  
13. [ ] **App details** full description plus screenshots (demo video optional)  
14. [ ] **Pricing** paid, **$150/month**, 14 day trial, billed in the app (copy in `docs/LISTING.md`)  
15. [ ] **Support** `integrations@methoddata.com` plus privacy URL `https://syncformindbody.methoddata.com/privacy` and terms URL `https://syncformindbody.methoddata.com/terms`  
16. [ ] Setup docs URL `https://syncformindbody.methoddata.com/setup-guide`

### E. Submit — later, not now

Do not submit until: counsel replaces privacy/terms, Stripe is **live**, and we explicitly turn on production billing.

17. [ ] Counsel sign-off on `docs/LEGAL_GAPS.md` and published `/privacy` `/terms`  
18. [ ] Manager sign-off on deferred items (queue, Mindbody activation model)  
19. [ ] Live Stripe keys + live Price (not test) — only when asked  
20. [ ] Submit listing for HubSpot Ecosystem Quality review  
21. [ ] Watch for HubSpot email feedback (initial review often within ~10 business days)  

### F. After submit (parallel, not blocking)

22. [ ] Plan **1.0.1**: commercial Mindbody activation + durable queue for backfill  

---

**Quick paste for HubSpot fields:** see `docs/LISTING.md` (name, tagline, short and full description, **$150/month** pricing). Do not submit until Stripe is live.
