# Mindbody Sync

**Privacy Policy**

Version 1.0 · Last updated September 21, 2026

## Release details

| Field | Value |
|---|---|
| App | Mindbody Sync |
| Release | 1.0 |
| Provider | Method Data |
| Support | integrations@methoddata.com |
| App URL | https://testhubspotapp.vercel.app |
| User guide | https://testhubspotapp.vercel.app/setup-guide |
| Terms | https://testhubspotapp.vercel.app/terms |
| Privacy | https://testhubspotapp.vercel.app/privacy |
| Billing | https://testhubspotapp.vercel.app/billing |

## 1 Overview

Mindbody Sync ("the App") is a HubSpot marketplace application that helps businesses synchronize contact and deal data between Mindbody and HubSpot. This policy describes what information we process when you install and use the App.

## 2 Information we process

| Category | What we process | Where |
|---|---|---|
| HubSpot | Portal ID, hub domain, OAuth tokens (encrypted), granted scopes, and the CRM records you choose to sync (contacts, deals, line items, and mapped custom properties) | App database, and your HubSpot portal |
| Mindbody | Site ID, site API key (encrypted), staff username, staff password (encrypted), Mindbody tokens (encrypted), plus client, sale, contract, appointment, and visit data needed for sync | App database, and your Mindbody site |
| Webhooks | Subscription ID, signature key (encrypted), event IDs, and JSON payloads from HubSpot and Mindbody when webhooks are active | App database |
| Sync | Field mappings, record ID maps, and run logs | App database |
| Billing | Stripe customer, subscription, and price IDs, status, period end, cancel-at-period-end, and billing email. We may show card brand, last four digits, and expiry from Stripe. Full card numbers are not stored. | App database and Stripe |
| Session | A signed session cookie after HubSpot install so you can open the tenant dashboard | Cookie |

The App does not request HubSpot sensitive-data scopes.

Version 1.0 collects your Mindbody Site ID, site API key, and staff login because that is how the App connects to your site.

## 3 How we use information

We use this information only to:

- Authenticate your HubSpot and Mindbody connections
- Perform the syncs and mappings you configure
- Show reports and diagnose sync failures
- Bill the subscription through Stripe
- Maintain security, prevent abuse, and improve reliability

We do not sell customer personal data. We do not use synced CRM or Mindbody records for advertising.

## 4 Storage and security

Connection secrets (OAuth tokens, API keys, staff passwords, webhook signature keys) are encrypted at rest. Data is stored in the App database and processed on the hosting and job-queue providers that run the App. Access is limited to operating the App for your tenant.

## 5 Third-party services

The App exchanges data with HubSpot and Mindbody under your authorization. Payment is processed by Stripe; we do not store full card numbers.

These providers process data to run the App:

| Provider | Role |
|---|---|
| HubSpot | CRM you authorize; OAuth and CRM APIs |
| Mindbody | Studio platform you connect; API and optional Push webhooks |
| Stripe | Payments, Checkout, Customer Portal, and invoices |
| Vercel | App hosting |
| Supabase | Application database |
| AWS | Job queue (SQS and Lambda) used to run sync jobs |

Their use of data is governed by their own terms and privacy policies, in addition to this policy.

HubSpot is a trademark of HubSpot, Inc. Mindbody is a trademark of Mindbody, Inc. We are not affiliated with, sponsored by, or endorsed by HubSpot or Mindbody.

## 6 Retention

We retain connection and sync data while your installation remains active and for a reasonable period afterward for security, billing, and dispute resolution. You may request deletion of your tenant data by contacting support.

Uninstalling the App from HubSpot revokes HubSpot OAuth access and stops sync. It does not automatically delete HubSpot contacts or deals already written into your portal. Stripe and HubSpot keep data according to their own terms.

## 7 Your choices

- Uninstall the HubSpot app to revoke HubSpot OAuth access
- Remove or update Mindbody credentials in Settings
- Disable sync types or directions in Settings
- Cancel on Billing if you want to stop paying and keep the App installed until the current trial or paid period ends
- Email integrations@methoddata.com to request export or deletion of tenant data stored by the App (tokens, Mindbody credentials, sync logs)

## 8 Contact

Privacy and support requests: integrations@methoddata.com

- User guide: https://testhubspotapp.vercel.app/setup-guide
- Terms of Service: https://testhubspotapp.vercel.app/terms
- Privacy Policy (this page): https://testhubspotapp.vercel.app/privacy
