# MethodData Sync For Mindbody — legal & docs handoff

> **Superseded for the legal text (14 Oct 2026).** `/terms`, `/privacy`, and the new `/dpa` now carry Josh's v5 drafts. The engineering drafts quoted further down are history. For current status, edits awaiting Josh's sign-off, and open placeholders, see `docs/LEGAL_GAPS.md`.

**For:** Josh / counsel, Nico, Mike, and anyone drafting HubSpot Marketplace copy.  
**App:** MethodData Sync For Mindbody (Method Data HubSpot marketplace app)  
**Support:** integrations@methoddata.com  
**Draft public URLs (sandbox, not company production):**  
- Privacy: https://testhubspotapp.vercel.app/privacy  
- Terms: https://testhubspotapp.vercel.app/terms  
- Setup guide: https://testhubspotapp.vercel.app/setup-guide  

This file is the shareable package: what we already published as boilerplate, how we should host it for HubSpot, and what counsel still has to write. Pages below are **drafts**. They are not legal advice and must not be treated as finished Marketplace legal.

---

## 1. How we should host this (Nico vs app-domain)

Internal discussion: Nico suggested a company place to host documentation, drop in boilerplate, and have Josh write the legal parts. Roberto asked whether Terms should live on each app domain (`AppDomain.com/privacy`).

**Do both. They solve different jobs.**

| Place | Role |
|---|---|
| Company wiki / Drive / shared docs | Team editing. Bounce drafts to Josh. **Not** the HubSpot listing URL unless the page is public with no login. |
| Company legal home (recommended long-term) | Shared Method Data Privacy, Terms, DPA — same entity, subprocessors, GDPR/CCPA for every HubSpot app. |
| Each app’s production domain | What customers and HubSpot actually open. Short product pages plus links to company legal, **or** the full policies served at `/privacy` and `/terms`. |

HubSpot Marketplace only requires **public HTTPS URLs** (no SSO) for Privacy, Terms, and documentation. They do **not** have to be on the app hostname. An internal wiki that needs login will fail review.

**Recommended for Method Data (this app and iHub):**

1. Josh writes the real policies from the boilerplate and facts below.  
2. Publish on the **company production app domain** after cutover (not `testhubspotapp.vercel.app`): `/privacy`, `/terms`, `/setup-guide`.  
3. Optionally also publish company-wide pages on methoddata.com and have the app pages say “this is a Method Data product” and link there.  
4. Keep the wiki as the drafting surface if useful. Freeze **stable public URLs** on the listing.

Setup guide can stay on the app. That is product documentation, not a lawyer document.

---

## 2. Are the current pages good enough?

| Page | For Josh as a starting draft | For HubSpot as final legal |
|---|---|---|
| Setup guide | Yes | Yes, once URLs are on the company domain and screenshots of the OAuth scope screen are added to the listing |
| Privacy | Yes — facts are mostly accurate | **No** |
| Terms | Yes — product/pricing/cancel behavior is described | **No** |

Engineering did not try to write finished GDPR/CCPA/DPA language. The current pages exist so there is a URL and so counsel is not starting from a blank file.

---

## 3. Facts counsel can rely on

### What the app stores

| Category | What | Where |
|---|---|---|
| HubSpot | Portal ID, hub domain, OAuth access/refresh tokens (encrypted), granted scopes | Our database (`hubspot_accounts`) |
| Mindbody (1.0) | Site ID, site API key (encrypted), staff username (plaintext), staff password (encrypted), Mindbody tokens (encrypted) | `mindbody_accounts` |
| Webhooks | Subscription ID, message signature key (encrypted), event IDs, JSON payloads | `mindbody_webhook_subscriptions`, `webhook_deliveries` |
| Sync | Field mappings, entity id maps, run logs | `field_mappings`, `entity_mappings`, `sync_runs`, `sync_events` |
| Billing | Stripe customer / subscription / price ids, status, period end, cancel-at-period-end, billing email | `billing_subscriptions` |
| Session | Signed session cookie after HubSpot install | Cookie |
| Cards | **Not stored.** Customer enters the card on Stripe Checkout / Customer Portal. App may show brand, last4, expiry from Stripe. | Stripe |

### Subprocessors to name (confirm legal names, regions, DPAs)

| Vendor | Role |
|---|---|
| HubSpot | CRM the customer authorizes; OAuth and CRM APIs |
| Mindbody | Studio platform the customer connects; API + optional Push webhooks |
| Stripe | Payments, Checkout, Customer Portal, invoices. We do not store PAN/CVC. |
| Vercel | App hosting |
| Supabase | Postgres tenant database |
| AWS | SQS + Lambda job queue (in use for 1.0) |

### Product / billing (must stay aligned everywhere)

- Price: **USD $150 per month per HubSpot portal**
- 14-day trial; **card required**; not charged on day one
- After trial, Stripe charges the saved card unless they cancel
- Cancel **in the app**: access until end of current trial or paid period
- Uninstall from HubSpot: sync stops; Stripe does not charge again after the current period ends
- Payments path: Stripe-hosted Checkout → webhook updates subscription; card changes via Stripe Customer Portal

### Sync (for privacy “what we process” and listing honesty)

- **Contacts:** both ways when the portal saves Both ways. Same mapping table. Read-only Mindbody fields (balance, ids, visit counts) are not written back.
- **Deals / purchases / appointments / visits / line items:** Mindbody → HubSpot only. HubSpot deals do not create Mindbody POS.
- Do not advertise “full two-way sync.”
- 1.0 still collects **customer** Mindbody Site ID + API key + staff login. Commercial activation without customer API keys is later (1.0.1).

HubSpot scopes requested (no sensitive-data scopes):  
`crm.objects.contacts.read/write`, `crm.objects.deals.read/write`, `crm.objects.line_items.read/write`, `crm.schemas.contacts.read/write`, `crm.schemas.deals.read/write`, `crm.schemas.line_items.read`, plus `oauth`.

---

## 4. What Josh still has to write (gaps)

### Privacy

1. Legal entity: full company name, registered address. Pages say “MethodData”; confirm “Method Data.”
2. Controller vs processor (we process HubSpot/Mindbody data on the customer’s instructions; we are controller or joint for billing/account data).
3. GDPR: lawful bases, international transfers (SCCs / DPF), EU/UK representative, data-subject rights.
4. CCPA/CPRA: California rights; “do not sell” in the statutory sense (the draft already says we do not sell data — counsel should use the statute’s meaning).
5. Named subprocessors (table above), plus how we announce changes if counsel wants that.
6. Real retention periods (not “a reasonable period”) for tokens, webhook payloads, sync logs, billing rows after uninstall.
7. Deletion / export: what we delete vs what Stripe and HubSpot keep; any SLA.
8. Customer DPA URL or “available on request.”
9. Security + incident notification + location of processing. We encrypt secrets at rest; that is not a full security section.
10. Children (B2B: not directed at children).
11. Cookie list (session only today; no marketing pixels unless someone adds them).
12. We do not request HubSpot sensitive-data scopes.

### Terms

1. Governing law **and venue** (draft: “laws of the United States” only).
2. Refunds, taxes, failed payments / dunning, what happens if Stripe cannot charge after the trial.
3. Keep **$150/month** aligned with home, billing, listing, and the live Stripe Price.
4. Stripe as payment processor; link Stripe’s terms.
5. Limitation of liability today is **max(12 months of fees, USD $100)**. The $100 floor is below one month. Counsel should reset.
6. DPA incorporation; order of precedence with [HubSpot Marketplace Terms of Use](https://legal.hubspot.com/marketplace-tou).
7. Acceptable use aligned with HubSpot AUP / restricted industries.

---

## 5. Current Privacy Policy boilerplate

*Last updated: September 15, 2026. Draft for counsel rewrite.*

### Overview

MethodData Sync For Mindbody ("the App") is a HubSpot marketplace application that helps businesses synchronize contact and deal data between Mindbody and HubSpot. This policy describes what information we process when you install and use the App.

### Information we process

- **HubSpot account data:** portal ID, OAuth tokens, and CRM records you choose to sync (for example contacts, deals, and line items), including mapped custom properties.
- **Mindbody account data:** site ID, site API key, and staff username/password you provide, plus client, sale, contract, appointment, and visit data needed for sync.
- **Operational logs:** sync run status, errors, and webhook delivery metadata used to operate and troubleshoot the App.
- **Billing data:** Stripe customer and subscription identifiers, billing email, and subscription status. Card numbers stay with Stripe.
- **Session data:** a signed session cookie so you can access your tenant dashboard after HubSpot install.

### How we use information

We use this information only to:

- Authenticate your HubSpot and Mindbody connections
- Perform the syncs and mappings you configure
- Show reports and diagnose sync failures
- Maintain security, prevent abuse, and improve reliability

We do not sell customer personal data. We do not use synced CRM or Mindbody records for advertising.

### Storage and security

Connection secrets (OAuth tokens, API keys, staff passwords, webhook signature keys) are encrypted at rest. Data is stored in our application database and processed on our hosting provider. Access is limited to operating the App for your tenant.

### Third-party services

The App exchanges data with HubSpot and Mindbody under your authorization. Payment is processed by Stripe; we do not store full card numbers. Hosting and database providers process data on our behalf to run the App. Their use of data is governed by their own terms and privacy policies, in addition to this policy.

### Retention

We retain connection and sync data while your installation remains active and for a reasonable period afterward for security, billing, and dispute resolution. You may request deletion of your tenant data by contacting support.

### Your choices

- Uninstall the HubSpot app to revoke HubSpot OAuth access
- Remove or update Mindbody credentials in Settings
- Disable sync types or directions in Settings
- Contact support to request export or deletion of tenant data

### Contact

Privacy and support requests: integrations@methoddata.com

---

## 6. Current Terms of Service boilerplate

*Last updated: September 15, 2026. Draft for counsel rewrite. The live page includes a footer that these Terms are not legal advice.*

### Agreement

These Terms of Service ("Terms") govern your access to and use of MethodData Sync For Mindbody ("the App"), a software integration operated by MethodData ("we," "us," or "our"). By installing the App, connecting your accounts, or using any part of the service, you agree to these Terms and to our Privacy Policy, which is incorporated by reference.

If you are using the App on behalf of a company or other organization, you represent that you have authority to bind that organization, and "you" refers to that organization.

### What the App does

The App helps businesses synchronize contact and deal data between Mindbody and HubSpot according to the settings you configure. Features may include OAuth-based HubSpot installation, Mindbody credential connection, field and pipeline mappings, manual test sync, full sync, webhook-driven updates, and sync reporting.

Available features, sync directions, and supported record types may change over time. We may add, modify, or remove functionality with reasonable notice when practicable.

### Third-party services

The App integrates with HubSpot and Mindbody. Those platforms are operated by third parties and are subject to their own terms, privacy policies, and acceptable use rules. We do not control HubSpot or Mindbody and are not responsible for their availability, API changes, rate limits, outages, or data handling.

HubSpot is a trademark of HubSpot, Inc. Mindbody is a trademark of Mindbody, Inc. We are not affiliated with, sponsored by, or endorsed by HubSpot or Mindbody. Your use of the App from the HubSpot Marketplace is also subject to the HubSpot Marketplace Terms of Use: https://legal.hubspot.com/marketplace-tou

### Account access and authorization

- You authorize the App to access your HubSpot account through HubSpot OAuth using the scopes shown during installation.
- You are responsible for providing valid Mindbody credentials and keeping them accurate and up to date.
- You must have the rights and permissions needed to connect each account and to sync the data you choose to sync.
- You must not share dashboard access or attempt to access another customer's tenant data.

### Acceptable use

You agree not to:

- Use the App in violation of applicable law or third-party terms
- Use the App for restricted industries or purposes prohibited by HubSpot's acceptable use policies
- Attempt to reverse engineer, disrupt, overload, or gain unauthorized access to the App or related systems
- Misrepresent your identity, submit false credentials, or use the App to process data you do not have permission to use
- Resell or sublicense the App except as expressly permitted in writing by us

### Your data

As between you and us, you retain ownership of your business data, including CRM and Mindbody records processed through the App. You grant us a limited license to access, process, store, and transmit that data solely to provide, secure, maintain, and improve the App as described in our Privacy Policy.

You are responsible for the accuracy, quality, and legality of data you sync and for obtaining any consents required under applicable privacy laws.

### Service availability and disclaimers

The App is provided on an "as is" and "as available" basis. We do not guarantee uninterrupted operation, error-free sync, real-time delivery, or that synced data will always match your source systems. Sync results depend on your configuration, third-party API behavior, network conditions, and data quality.

To the fullest extent permitted by law, we disclaim all warranties, whether express, implied, or statutory, including implied warranties of merchantability, fitness for a particular purpose, and non-infringement.

### Pricing

The App is billed at USD $150 per month per HubSpot portal through Stripe. A payment method is required to start a 14-day trial. After the trial, Stripe charges the saved card unless you cancel in the App or the current period ends after an uninstall.

If you cancel your subscription in the App, you keep access until the end of the then-current trial or paid period. If you uninstall the App from HubSpot, sync stops until you reinstall. Stripe keeps the current period and does not charge again after that period ends. Reinstalling the same portal before then continues the same subscription.

### Suspension and termination

You may stop using the App at any time by uninstalling it from your HubSpot account and removing Mindbody credentials in Settings. Uninstalling from HubSpot turns off sync. Stripe keeps the current trial or paid period and does not charge again after it ends.

We may suspend or terminate access if you violate these Terms, if required by law, if a third-party integration becomes unavailable, or to protect the security or integrity of the service.

Upon termination, we will stop processing new syncs. We may retain certain data for a reasonable period for security, backup, billing, and legal compliance, as described in our Privacy Policy. You may contact support to request deletion of tenant data.

### Limitation of liability

To the fullest extent permitted by law, we will not be liable for any indirect, incidental, special, consequential, or punitive damages, or for lost profits, revenue, data, or business opportunities, arising from or related to your use of the App.

Our total liability for any claim arising out of or relating to the App or these Terms will not exceed the greater of (a) the amount you paid us for the App in the twelve months before the claim, or (b) one hundred U.S. dollars (USD $100).

### Indemnity

You will defend, indemnify, and hold us harmless from claims, damages, losses, and expenses (including reasonable legal fees) arising from your use of the App, your data, your violation of these Terms, or your violation of applicable law or third-party rights.

### Changes to these Terms

We may update these Terms from time to time. When we do, we will revise the "Last updated" date. Material changes may also be communicated through the App, by email, or on our website. Continued use after changes become effective constitutes acceptance of the updated Terms.

### General

- These Terms, together with the Privacy Policy, are the entire agreement between you and us regarding the App.
- If any provision is found unenforceable, the remaining provisions will remain in effect.
- Our failure to enforce a provision is not a waiver of our right to do so later.
- These Terms are governed by the laws of the United States, without regard to conflict-of-law rules, except where mandatory local law applies.

### Contact

Questions about these Terms: integrations@methoddata.com

---

## 7. Setup guide (already in good shape)

Live: https://testhubspotapp.vercel.app/setup-guide  

It already walks through: what the app does, requirements, HubSpot install + scopes, Mindbody connect (Site ID / API key / staff login), configure sync and mappings, small Test Sync vs full sync vs webhooks, Reports, disconnect, uninstall vs cancel billing, support.

**Small accuracy note for whoever updates it after legal:** contacts can sync both ways if the portal saves Both ways. Purchases stay Mindbody → HubSpot. The current guide still leans “primary path is Mindbody → HubSpot,” which is the right default for most studios, but listing copy should not contradict Both ways for contacts.

HubSpot listing still needs screenshots (including the scope approval screen). That is ops, not Josh.

---

## 8. Suggested next step

1. Put this file on Google Drive and share with Nico / Josh.  
2. Josh rewrites Privacy, Terms, and DPA approach using sections 3–6.  
3. Publish on the **company** production domain (`/privacy`, `/terms`, `/setup-guide`).  
4. Point the HubSpot listing at those company URLs. Do not submit the listing from the personal sandbox host.

If ChatGPT is used to reformat into company-wiki pages, keep the **facts tables and $150 / trial / Stripe / no-PAN** language intact and mark every legal conclusion as needing Josh’s sign-off.
