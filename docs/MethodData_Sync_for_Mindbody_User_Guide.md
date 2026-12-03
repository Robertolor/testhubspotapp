# MethodData Sync For Mindbody

**User guide**

Version 1.0 · Last updated September 21, 2026

## Release details

| Field | Value |
|---|---|
| App | MethodData Sync For Mindbody |
| Release | 1.0 |
| Provider | Method Data |
| Support | integrations@methoddata.com |
| App URL | https://syncformindbody.methoddata.com |
| User guide | https://syncformindbody.methoddata.com/setup-guide |
| Terms | https://syncformindbody.methoddata.com/terms |
| Privacy | https://syncformindbody.methoddata.com/privacy |
| Billing | https://syncformindbody.methoddata.com/billing |

## 1 About the app

MethodData Sync For Mindbody connects a Mindbody site to a HubSpot portal so studio and wellness teams can keep CRM data current without spreadsheet exports. You install from HubSpot, connect one Mindbody site, map fields, run a small test sync, then use live updates and Reports.

### Supported records and directions

| Record | Direction | What happens |
|---|---|---|
| Contacts (Mindbody clients and HubSpot contacts) | Mindbody → HubSpot, HubSpot → Mindbody, or Both ways | Uses the field mappings you save. If you choose Both ways, the same mapping table is applied in reverse. Read-only Mindbody fields such as account balance, ids, and visit counts are not written back. |
| Deals from sales, contracts, appointments, and visits | Mindbody → HubSpot | Purchases stay source of truth in Mindbody. Changing a HubSpot deal does not create a Mindbody POS sale. |
| Sale line items | Mindbody → HubSpot | Added onto HubSpot deals when Mindbody sends line items on the sale. |

### Limits

- Each HubSpot portal connects to one Mindbody site. The Mindbody sandbox (site ID -99) can be used by more than one portal.
- A Mindbody client needs a valid email to sync as a HubSpot contact.
- Empty HubSpot values do not clear the matching Mindbody field.
- Deleting a HubSpot contact or deal does not delete the matching record in Mindbody.
- Contacts can sync both ways. Purchases do not. This is not a full two-way sync of every object.
- Try a small sync copies up to 20 contacts or 20 deals. Run those two actions separately.
- Version 1.0 asks you for Mindbody Site ID, site API key, and a staff login with API access.

## 2 Before you start

- A HubSpot account where you can install marketplace apps (Super Admin, or a user with app-install permission).
- A Mindbody site with Public API access: Site ID, site API key, and a staff email and password allowed to use the API.
- Authority to connect both accounts and to process the contacts and purchases you choose to sync.
- A payment method to start a 14-day trial. After the trial, Stripe charges $150 per month per HubSpot portal unless you cancel on Billing. You are not charged on day one. Card details are entered on Stripe Checkout, not in this app.

## 3 Install and connect

1. Open the MethodData Sync For Mindbody listing in the HubSpot Marketplace and select Install app, or open https://syncformindbody.methoddata.com and choose Install with HubSpot.
2. Sign in to HubSpot, select the portal to connect, and review the requested permissions. The app asks to read and write contacts, deals, and line items, plus the matching schema scopes. Select Connect app.
3. After authorization you land on Setup (`/setup`).
4. Open Settings (`/settings`). In the Mindbody connection section enter Site ID, API key, staff email, and staff password. Select Save connection.
5. When connected, Settings shows the site ID and staff email. Use Update connection later if credentials change. The app registers Mindbody webhooks automatically when possible; you do not need to create them in the Mindbody admin UI.

## 4 Configure your sync

1. Open Settings. Under What to sync, enable Contacts and/or Deals (memberships & purchases).
2. Choose direction. For contacts, start with Mindbody → HubSpot, or choose HubSpot → Mindbody or Both ways. Deals are written into HubSpot from Mindbody; HubSpot deals do not create Mindbody POS sales.
3. If syncing deals, pick the HubSpot deal pipeline (or leave HubSpot’s default) and map Mindbody deal types to pipeline stages. Select Save what to sync.
4. Optional filters: skip purchases below an amount; only sync from a cutoff date; optionally move the cutoff forward after each successful sync; extra types such as appointments, visits, and line items. Select Save filters.
5. Open Mappings (`/settings/mappings`) to map Mindbody fields to HubSpot contact and deal properties. Save each entity section after editing.

### How records are matched

- Contacts: HubSpot stores the Mindbody client ID on the contact. If that ID is already mapped, the existing HubSpot contact is updated. Otherwise the contact is created or matched by email.
- A Mindbody client without a valid email cannot sync to HubSpot.
- HubSpot → Mindbody contact updates apply your saved mapping table in reverse. Identity fields and other non-writable Mindbody fields are skipped. Empty HubSpot values are skipped and do not blank the Mindbody field.
- If both sides just wrote the same contact, the app skips a reverse echo for a short window (about 10 seconds) so one update does not bounce forever.
- Deals are created or updated in HubSpot from Mindbody sales, contracts, appointments, or visits.
- Deleting a HubSpot contact or deal is not synced to Mindbody. Uninstall does not delete records already written into HubSpot.

## 5 Run and verify your first sync

1. In Settings, use Try a small sync. Choose Sync 20 contacts or Sync 20 deals. Do not run both at the same time.
2. Open Reports to watch the run. Confirm a sample of mapped fields in HubSpot, and in Mindbody if you enabled HubSpot → Mindbody or Both ways for contacts.
3. When the sample is correct, use Advanced: sync everything only if you need a larger backfill. Prefer a cutoff date to limit Mindbody API usage.

### How to read Reports

- Success: the record was created or updated.
- Skipped: the record was intentionally not written (wrong direction, missing email, recently synced echo, read-only field, or a deal that originated in Mindbody).
- Failed: the row shows an error. Fix mappings or credentials, then run another small sync.

After HubSpot install and Mindbody connection, the app registers webhooks when the site supports them. New or updated Mindbody clients and purchases can sync into HubSpot without a manual click. HubSpot contact changes sync to Mindbody only when contact direction is HubSpot → Mindbody or Both ways. Timing depends on Mindbody Push and the job queue; it is not guaranteed real-time. Some Mindbody sandbox sites do not emit webhooks reliably — use Try a small sync to validate mappings first.

## 6 Manage billing and access

The subscription is $150 per month per HubSpot portal, billed in USD through Stripe. Open Billing in the app to start a 14-day trial. A card is required. You are not charged on day one. After the trial, Stripe charges the saved card unless you cancel.

- To update the card or open invoices: Billing → Stripe Customer Portal.
- To cancel but keep the app installed: cancel on Billing. Access continues until the end of the current trial or paid period. Stripe does not charge again after that period ends.
- To uninstall from HubSpot: Settings → Integrations → Connected apps → MethodData Sync For Mindbody → Uninstall. Sync stops immediately. Stripe does not charge again after the current period ends. The data the app stores for your portal is deleted 7 days after the uninstall is detected; reinstall before then to keep your settings and plan.
- To stop syncing without uninstalling: in Settings, turn off Contacts and Deals, then save. You can also use Update connection to remove or replace Mindbody credentials. Records already created in HubSpot stay in HubSpot.
- To delete the data stored by the app right away (tokens, Mindbody credentials, mappings, sync logs): Settings → Delete my data → Yes, delete my data. This cancels the subscription immediately; remaining trial or paid time is not refunded. Records already in HubSpot or Mindbody are not deleted. You can also email integrations@methoddata.com to request export or deletion. Stripe and HubSpot keep data according to their own terms.

## 7 Troubleshooting

| Issue | What to check |
|---|---|
| Connection fails | Confirm HubSpot install permissions, Mindbody Site ID, API key, and staff login. Use Update connection in Settings if access expired. Staff must be allowed to use the Mindbody API. |
| Records do not sync | Check that Contacts or Deals are enabled, the direction allows that side, the client has a valid email, filters or a cutoff date are not excluding the record, and the subscription is active after the trial. |
| Unexpected field values | Open Mappings. Confirm the HubSpot property and Mindbody field. Read-only Mindbody fields never write back. Empty HubSpot values do not clear Mindbody. Custom number fields must use a HubSpot number property and values Mindbody accepts. |
| Sync errors or delays | Open Reports, open the run, and read the failed event. Fix the cause, then run another small sync. Do not retry a full sync until the sample is clean. Contact support with the run ID if it stays failed. |

## 8 Contact support

Email integrations@methoddata.com with the app version (1.0), your HubSpot portal ID, approximate time, and the Reports run ID. Include redacted screenshots when useful. Do not send passwords, API keys, tokens, or extra customer data. We aim to send a first response within three business days.

- Terms and Conditions: https://syncformindbody.methoddata.com/terms
- Privacy Policy: https://syncformindbody.methoddata.com/privacy
- Data Processing Addendum: https://syncformindbody.methoddata.com/dpa
- Setup guide (same content as this user guide, on the app): https://syncformindbody.methoddata.com/setup-guide
