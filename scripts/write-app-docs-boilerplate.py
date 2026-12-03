"""Write the MethodData Sync For Mindbody product user guide (not legal boilerplate)."""
from docx import Document
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

OUT = r"C:\Users\User\Downloads\MethodData_Sync_for_Mindbody_App_Documentation.docx"
OUT2 = r"C:\Users\User\Documents\testhubspotapp\docs\MethodData_Sync_for_Mindbody_User_Guide.docx"

APP_URL = "https://testhubspotapp.vercel.app"
SUPPORT = "integrations@methoddata.com"


def set_run_font(run, size=11, bold=False, italic=False, color=None):
    run.font.name = "Calibri"
    run._element.rPr.rFonts.set(qn("w:eastAsia"), "Calibri")
    run.font.size = Pt(size)
    run.bold = bold
    run.italic = italic
    if color:
        run.font.color.rgb = RGBColor(*color)


def add_heading_styled(doc, text, level=1):
    p = doc.add_heading(text, level=level)
    for run in p.runs:
        set_run_font(run, size=16 if level == 1 else 13 if level == 2 else 12, bold=True)
    return p


def add_p(doc, text, *, bold=False, italic=False, size=11):
    p = doc.add_paragraph()
    run = p.add_run(text)
    set_run_font(run, size=size, bold=bold, italic=italic)
    p.paragraph_format.space_after = Pt(8)
    return p


def add_bullets(doc, items):
    for item in items:
        p = doc.add_paragraph(item, style="List Bullet")
        for run in p.runs:
            set_run_font(run)
        p.paragraph_format.space_after = Pt(4)


def add_numbered(doc, items):
    for item in items:
        p = doc.add_paragraph(item, style="List Number")
        for run in p.runs:
            set_run_font(run)
        p.paragraph_format.space_after = Pt(4)


def add_table(doc, headers, rows):
    table = doc.add_table(rows=1 + len(rows), cols=len(headers))
    table.style = "Table Grid"
    for i, h in enumerate(headers):
        cell = table.rows[0].cells[i]
        cell.text = h
        for p in cell.paragraphs:
            for run in p.runs:
                set_run_font(run, size=10, bold=True)
    for r_i, row in enumerate(rows):
        for c_i, val in enumerate(row):
            cell = table.rows[r_i + 1].cells[c_i]
            cell.text = val
            for p in cell.paragraphs:
                for run in p.runs:
                    set_run_font(run, size=10)
    doc.add_paragraph()
    return table


def build():
    doc = Document()
    section = doc.sections[0]
    section.top_margin = Inches(0.9)
    section.bottom_margin = Inches(0.9)
    section.left_margin = Inches(1)
    section.right_margin = Inches(1)

    t = doc.add_paragraph()
    r = t.add_run("MethodData Sync For Mindbody")
    set_run_font(r, size=22, bold=True)
    t.paragraph_format.space_after = Pt(0)

    st = doc.add_paragraph()
    r = st.add_run("User guide")
    set_run_font(r, size=14)
    st.paragraph_format.space_after = Pt(4)

    meta = doc.add_paragraph()
    r = meta.add_run("Version 1.0  ·  Last updated September 21, 2026")
    set_run_font(r, size=11, italic=True, color=(80, 80, 80))

    add_heading_styled(doc, "Release details", 1)
    add_table(
        doc,
        ["Field", "Value"],
        [
            ["App", "MethodData Sync For Mindbody"],
            ["Release", "1.0"],
            ["Provider", "Method Data"],
            ["Support", SUPPORT],
            ["App URL", APP_URL],
            ["User guide", f"{APP_URL}/setup-guide"],
            ["Terms", f"{APP_URL}/terms"],
            ["Privacy", f"{APP_URL}/privacy"],
            ["Billing", f"{APP_URL}/billing"],
        ],
    )

    add_heading_styled(doc, "1 About the app", 2)
    add_p(
        doc,
        "MethodData Sync For Mindbody connects a Mindbody site to a HubSpot portal so studio and wellness teams can keep CRM data current without spreadsheet exports. You install from HubSpot, connect one Mindbody site, map fields, run a small test sync, then use live updates and Reports.",
    )
    add_p(doc, "Supported records and directions", bold=True)
    add_table(
        doc,
        ["Record", "Direction", "What happens"],
        [
            [
                "Contacts (Mindbody clients and HubSpot contacts)",
                "Mindbody → HubSpot, HubSpot → Mindbody, or Both ways",
                "Uses the field mappings you save. If you choose Both ways, the same mapping table is applied in reverse. Read-only Mindbody fields such as account balance, ids, and visit counts are not written back.",
            ],
            [
                "Deals from sales, contracts, appointments, and visits",
                "Mindbody → HubSpot",
                "Purchases stay source of truth in Mindbody. Changing a HubSpot deal does not create a Mindbody POS sale.",
            ],
            [
                "Sale line items",
                "Mindbody → HubSpot",
                "Added onto HubSpot deals when Mindbody sends line items on the sale.",
            ],
        ],
    )
    add_p(doc, "Limits", bold=True)
    add_bullets(
        doc,
        [
            "Each HubSpot portal connects to one Mindbody site. The Mindbody sandbox (site ID -99) can be used by more than one portal.",
            "A Mindbody client needs a valid email to sync as a HubSpot contact.",
            "Empty HubSpot values do not clear the matching Mindbody field.",
            "Deleting a HubSpot contact or deal does not delete the matching record in Mindbody.",
            "Contacts can sync both ways. Purchases do not. This is not a full two-way sync of every object.",
            "Try a small sync copies up to 20 contacts or 20 deals. Run those two actions separately.",
            "Version 1.0 asks you for Mindbody Site ID, site API key, and a staff login with API access.",
        ],
    )

    add_heading_styled(doc, "2 Before you start", 2)
    add_bullets(
        doc,
        [
            "A HubSpot account where you can install marketplace apps (Super Admin, or a user with app-install permission).",
            "A Mindbody site with Public API access: Site ID, site API key, and a staff email and password allowed to use the API.",
            "Authority to connect both accounts and to process the contacts and purchases you choose to sync.",
            "A payment method to start a 14-day trial. After the trial, Stripe charges $150 per month per HubSpot portal unless you cancel on Billing. You are not charged on day one. Card details are entered on Stripe Checkout, not in this app.",
        ],
    )

    add_heading_styled(doc, "3 Install and connect", 2)
    add_numbered(
        doc,
        [
            f"Open the MethodData Sync For Mindbody listing in the HubSpot Marketplace and select Install app, or open {APP_URL} and choose Install with HubSpot.",
            "Sign in to HubSpot, select the portal to connect, and review the requested permissions. The app asks to read and write contacts, deals, and line items, plus the matching schema scopes. Select Connect app.",
            "After authorization you land on Setup (/setup).",
            "Open Settings (/settings). In the Mindbody connection section enter Site ID, API key, staff email, and staff password. Select Save connection.",
            "When connected, Settings shows the site ID and staff email. Use Update connection later if credentials change. The app registers Mindbody webhooks automatically when possible; you do not need to create them in the Mindbody admin UI.",
        ],
    )

    add_heading_styled(doc, "4 Configure your sync", 2)
    add_numbered(
        doc,
        [
            "Open Settings. Under What to sync, enable Contacts and/or Deals (memberships & purchases).",
            "Choose direction. For contacts, start with Mindbody → HubSpot, or choose HubSpot → Mindbody or Both ways. Deals are written into HubSpot from Mindbody; HubSpot deals do not create Mindbody POS sales.",
            "If syncing deals, pick the HubSpot deal pipeline (or leave HubSpot’s default) and map Mindbody deal types to pipeline stages. Select Save what to sync.",
            "Optional filters: skip purchases below an amount; only sync from a cutoff date; optionally move the cutoff forward after each successful sync; extra types such as appointments, visits, and line items. Select Save filters.",
            "Open Mappings (/settings/mappings) to map Mindbody fields to HubSpot contact and deal properties. Save each entity section after editing.",
        ],
    )
    add_p(doc, "How records are matched", bold=True)
    add_bullets(
        doc,
        [
            "Contacts: HubSpot stores the Mindbody client ID on the contact. If that ID is already mapped, the existing HubSpot contact is updated. Otherwise the contact is created or matched by email.",
            "A Mindbody client without a valid email cannot sync to HubSpot.",
            "HubSpot → Mindbody contact updates apply your saved mapping table in reverse. Identity fields and other non-writable Mindbody fields are skipped. Empty HubSpot values are skipped and do not blank the Mindbody field.",
            "If both sides just wrote the same contact, the app skips a reverse echo for a short window (about 10 seconds) so one update does not bounce forever.",
            "Deals are created or updated in HubSpot from Mindbody sales, contracts, appointments, or visits.",
            "Deleting a HubSpot contact or deal is not synced to Mindbody. Uninstall does not delete records already written into HubSpot.",
        ],
    )

    add_heading_styled(doc, "5 Run and verify your first sync", 2)
    add_numbered(
        doc,
        [
            "In Settings, use Try a small sync. Choose Sync 20 contacts or Sync 20 deals. Do not run both at the same time.",
            "Open Reports to watch the run. Confirm a sample of mapped fields in HubSpot, and in Mindbody if you enabled HubSpot → Mindbody or Both ways for contacts.",
            "When the sample is correct, use Advanced: sync everything only if you need a larger backfill. Prefer a cutoff date to limit Mindbody API usage.",
        ],
    )
    add_p(doc, "How to read Reports", bold=True)
    add_bullets(
        doc,
        [
            "Success: the record was created or updated.",
            "Skipped: the record was intentionally not written (wrong direction, missing email, recently synced echo, read-only field, or a deal that originated in Mindbody).",
            "Failed: the row shows an error. Fix mappings or credentials, then run another small sync.",
        ],
    )
    add_p(
        doc,
        "After HubSpot install and Mindbody connection, the app registers webhooks when the site supports them. New or updated Mindbody clients and purchases can sync into HubSpot without a manual click. HubSpot contact changes sync to Mindbody only when contact direction is HubSpot → Mindbody or Both ways. Timing depends on Mindbody Push and the job queue; it is not guaranteed real-time. Some Mindbody sandbox sites do not emit webhooks reliably — use Try a small sync to validate mappings first.",
    )

    add_heading_styled(doc, "6 Manage billing and access", 2)
    add_p(
        doc,
        "The subscription is $150 per month per HubSpot portal, billed in USD through Stripe. Open Billing in the app to start a 14-day trial. A card is required. You are not charged on day one. After the trial, Stripe charges the saved card unless you cancel.",
    )
    add_bullets(
        doc,
        [
            "To update the card or open invoices: Billing → Stripe Customer Portal.",
            "To cancel but keep the app installed: cancel on Billing. Access continues until the end of the current trial or paid period. Stripe does not charge again after that period ends.",
            "To uninstall from HubSpot: Settings → Integrations → Connected apps → MethodData Sync For Mindbody → Uninstall. Sync stops immediately. Stripe keeps the current period and does not charge again after it ends. Reinstall the same portal before that date to keep the same plan.",
            "To stop syncing without uninstalling: in Settings, turn off Contacts and Deals, then save. You can also use Update connection to remove or replace Mindbody credentials. Records already created in HubSpot stay in HubSpot.",
            f"To request deletion of data stored by the app (tokens, Mindbody credentials, sync logs), email {SUPPORT} after uninstalling. See the Privacy Policy. Stripe and HubSpot keep data according to their own terms.",
        ],
    )

    add_heading_styled(doc, "7 Troubleshooting", 2)
    add_table(
        doc,
        ["Issue", "What to check"],
        [
            [
                "Connection fails",
                "Confirm HubSpot install permissions, Mindbody Site ID, API key, and staff login. Use Update connection in Settings if access expired. Staff must be allowed to use the Mindbody API.",
            ],
            [
                "Records do not sync",
                "Check that Contacts or Deals are enabled, the direction allows that side, the client has a valid email, filters or a cutoff date are not excluding the record, and the subscription is active after the trial.",
            ],
            [
                "Unexpected field values",
                "Open Mappings. Confirm the HubSpot property and Mindbody field. Read-only Mindbody fields never write back. Empty HubSpot values do not clear Mindbody. Custom number fields must use a HubSpot number property and values Mindbody accepts.",
            ],
            [
                "Sync errors or delays",
                "Open Reports, open the run, and read the failed event. Fix the cause, then run another small sync. Do not retry a full sync until the sample is clean. Contact support with the run ID if it stays failed.",
            ],
        ],
    )

    add_heading_styled(doc, "8 Contact support", 2)
    add_p(
        doc,
        f"Email {SUPPORT} with the app version (1.0), your HubSpot portal ID, approximate time, and the Reports run ID. Include redacted screenshots when useful. Do not send passwords, API keys, tokens, or extra customer data.",
    )
    add_p(doc, f"Terms of Service: {APP_URL}/terms")
    add_p(doc, f"Privacy Policy: {APP_URL}/privacy")
    add_p(doc, f"Setup guide (same content as this user guide, on the app): {APP_URL}/setup-guide")

    doc.save(OUT)
    doc.save(OUT2)
    print(OUT)
    print(OUT2)


if __name__ == "__main__":
    build()
