# HubSpot Marketplace listing pack

Paste these fields into HubSpot. This is what a customer reads. Do not submit the listing until Stripe is in live mode.

Public app: `https://syncformindbody.methoddata.com`  
Privacy: `https://syncformindbody.methoddata.com/privacy`  
Terms: `https://syncformindbody.methoddata.com/terms`  
Setup guide: `https://syncformindbody.methoddata.com/setup-guide`  
Billing: `https://syncformindbody.methoddata.com/billing`  
Support: `integrations@methoddata.com`

## App name

```text
MethodData Sync For Mindbody
```

## Tagline

```text
Keep Mindbody clients and sales in sync with HubSpot contacts and deals.
```

## Short description

HubSpot often limits this to 80 characters.

```text
Sync Mindbody clients and sales with HubSpot contacts and deals.
```

## Full description

```text
MethodData Sync For Mindbody connects your Mindbody site to HubSpot so studio and wellness teams can keep CRM data current without spreadsheet exports.

Install from HubSpot, connect your Mindbody site, then start a 14 day trial on Billing. A card is required. You are not charged on day one. After the trial the plan is $150 per month per HubSpot portal.

With the app you can:

• Sync Mindbody clients with HubSpot contacts
• Sync Mindbody sales, contracts, appointments, and visits as HubSpot deals
• Add sale line items onto HubSpot deals when Mindbody sends them
• Map fields and deal pipeline stages for each HubSpot portal
• Run Test Sync to check mappings before you rely on live data
• Review each sync run and any errors in Reports

Each HubSpot portal connects to one Mindbody site. After the trial, Stripe charges $150 per month to the saved card unless you cancel. Cancel in the app and you keep access until the end of the current trial or paid period. Cards are entered on Stripe Checkout, not in this app.

Need help? Email integrations@methoddata.com
```

## Pricing (listing field)

HubSpot shows this for display only. Billing happens in the app.

```text
Paid. $150 per month per HubSpot portal, billed in the app through Stripe.

A card is required to start a 14 day trial. You are not charged today. After 14 days Stripe charges $150/month to the saved card unless you cancel. Card details are collected by Stripe Checkout, not by this app.

Cancel in the app and you keep access until the end of the current trial or paid period. Uninstall from HubSpot and sync stops; Stripe does not charge again after the current period ends. The app deletes the data it stores for your portal 7 days after the uninstall. Delete my data in Settings deletes it right away and cancels immediately.

Start billing from the Billing page after you install.
```

## Support

```text
integrations@methoddata.com
```

First response target: within three business days.

## Documentation URL

```text
https://syncformindbody.methoddata.com/setup-guide
```

## Privacy policy URL

```text
https://syncformindbody.methoddata.com/privacy
```

## Categories

CRM. If HubSpot offers Fitness and Wellness or Operations, add those too.

## Shared data (HubSpot listing table)

Do not advertise “full two-way sync.” Contacts can sync both ways. Purchases/deals do not.

The app requests HubSpot **read and write** on contacts, deals, and line items because 1.0 **writes into HubSpot**. HubSpot’s listing UI may label that as “to and from HubSpot.” Use this wording anyway:

| App object | HubSpot object | 1.0 supported direction | Notes for the listing |
|---|---|---|---|
| Mindbody client | Contact | Both ways when the portal saves **Both ways** | Mindbody → HubSpot and HubSpot → Mindbody use the same field-mapping table. Reverse skips read-only Mindbody fields (balance, ids, visit counts). HubSpot contacts with no Mindbody id are created in Mindbody only when direction allows it. |
| Mindbody sale / contract / appointment / visit | Deal | Mindbody → HubSpot | Purchases stay source-of-truth in Mindbody. HubSpot deals do not create Mindbody POS sales. |
| Mindbody sale line items | Line item | Mindbody → HubSpot | When Mindbody sends items. |

If HubSpot forces a bi-directional Shared data row because of write scopes, keep the description above. Do not claim HubSpot → Mindbody for **deals**.

## Screenshots (you capture these)

Use a clean portal with demo data only. PNG, about 1280px wide or larger. No real customer names or emails.

1. Home with Install with HubSpot (`https://syncformindbody.methoddata.com`)
2. Setup after install
3. Settings with Mindbody connected and sync options visible
4. Field mappings
5. Reports list with finished runs
6. One completed run with successful events

App icon: 800 by 800 if HubSpot does not already have one.

## Before you submit

1. Sign Acceptable Use Policy on the HubSpot Distribution tab.
2. Confirm the OAuth redirect is `https://syncformindbody.methoddata.com/api/oauth/hubspot/callback`.
3. Confirm `HUBSPOT_APP_ID` and `NEXT_PUBLIC_SUPPORT_EMAIL=integrations@methoddata.com` on Vercel Production.
4. Switch Stripe to live keys before HubSpot reviewers install. Test mode Checkout is not ready for Marketplace review.
5. HubSpot may also ask for several real customer installs. That can wait until you are ready for live billing.
