"""Write the MethodData Sync For Mindbody product Privacy Policy Word doc (same shape as the user guide)."""
from docx import Document
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

OUT = r"C:\Users\User\Downloads\MethodData_Sync_for_Mindbody_Privacy_Policy.docx"
OUT2 = r"C:\Users\User\Documents\testhubspotapp\docs\MethodData_Sync_for_Mindbody_Privacy_Policy.docx"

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
    r = st.add_run("Privacy Policy")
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

    add_heading_styled(doc, "1 Overview", 2)
    add_p(
        doc,
        'MethodData Sync For Mindbody ("the App") is a HubSpot marketplace application that helps businesses synchronize contact and deal data between Mindbody and HubSpot. This policy describes what information we process when you install and use the App.',
    )

    add_heading_styled(doc, "2 Information we process", 2)
    add_table(
        doc,
        ["Category", "What we process", "Where"],
        [
            [
                "HubSpot",
                "Portal ID, hub domain, OAuth tokens (encrypted), granted scopes, and the CRM records you choose to sync (contacts, deals, line items, and mapped custom properties)",
                "App database, and your HubSpot portal",
            ],
            [
                "Mindbody",
                "Site ID, site API key (encrypted), staff username, staff password (encrypted), Mindbody tokens (encrypted), plus client, sale, contract, appointment, and visit data needed for sync",
                "App database, and your Mindbody site",
            ],
            [
                "Webhooks",
                "Subscription ID, signature key (encrypted), event IDs, and JSON payloads from HubSpot and Mindbody when webhooks are active",
                "App database",
            ],
            [
                "Sync",
                "Field mappings, record ID maps, and run logs",
                "App database",
            ],
            [
                "Billing",
                "Stripe customer, subscription, and price IDs, status, period end, cancel-at-period-end, and billing email. We may show card brand, last four digits, and expiry from Stripe. Full card numbers are not stored.",
                "App database and Stripe",
            ],
            [
                "Session",
                "A signed session cookie after HubSpot install so you can open the tenant dashboard",
                "Cookie",
            ],
        ],
    )
    add_p(doc, "The App does not request HubSpot sensitive-data scopes.")
    add_p(
        doc,
        "Version 1.0 collects your Mindbody Site ID, site API key, and staff login because that is how the App connects to your site.",
    )

    add_heading_styled(doc, "3 How we use information", 2)
    add_p(doc, "We use this information only to:")
    add_bullets(
        doc,
        [
            "Authenticate your HubSpot and Mindbody connections",
            "Perform the syncs and mappings you configure",
            "Show reports and diagnose sync failures",
            "Bill the subscription through Stripe",
            "Maintain security, prevent abuse, and improve reliability",
        ],
    )
    add_p(
        doc,
        "We do not sell customer personal data. We do not use synced CRM or Mindbody records for advertising.",
    )

    add_heading_styled(doc, "4 Storage and security", 2)
    add_p(
        doc,
        "Connection secrets (OAuth tokens, API keys, staff passwords, webhook signature keys) are encrypted at rest. Data is stored in the App database and processed on the hosting and job-queue providers that run the App. Access is limited to operating the App for your tenant.",
    )

    add_heading_styled(doc, "5 Third-party services", 2)
    add_p(
        doc,
        "The App exchanges data with HubSpot and Mindbody under your authorization. Payment is processed by Stripe; we do not store full card numbers.",
    )
    add_p(doc, "These providers process data to run the App:")
    add_table(
        doc,
        ["Provider", "Role"],
        [
            ["HubSpot", "CRM you authorize; OAuth and CRM APIs"],
            ["Mindbody", "Studio platform you connect; API and optional Push webhooks"],
            ["Stripe", "Payments, Checkout, Customer Portal, and invoices"],
            ["Vercel", "App hosting"],
            ["Supabase", "Application database"],
            ["AWS", "Job queue (SQS and Lambda) used to run sync jobs"],
        ],
    )
    add_p(
        doc,
        "Their use of data is governed by their own terms and privacy policies, in addition to this policy.",
    )
    add_p(
        doc,
        "HubSpot is a trademark of HubSpot, Inc. Mindbody is a trademark of Mindbody, Inc. We are not affiliated with, sponsored by, or endorsed by HubSpot or Mindbody.",
    )

    add_heading_styled(doc, "6 Retention", 2)
    add_p(
        doc,
        "We retain connection and sync data while your installation remains active and for a reasonable period afterward for security, billing, and dispute resolution. You may request deletion of your tenant data by contacting support.",
    )
    add_p(
        doc,
        "Uninstalling the App from HubSpot revokes HubSpot OAuth access and stops sync. It does not automatically delete HubSpot contacts or deals already written into your portal. Stripe and HubSpot keep data according to their own terms.",
    )

    add_heading_styled(doc, "7 Your choices", 2)
    add_bullets(
        doc,
        [
            "Uninstall the HubSpot app to revoke HubSpot OAuth access",
            "Remove or update Mindbody credentials in Settings",
            "Disable sync types or directions in Settings",
            "Cancel on Billing if you want to stop paying and keep the App installed until the current trial or paid period ends",
            f"Email {SUPPORT} to request export or deletion of tenant data stored by the App (tokens, Mindbody credentials, sync logs)",
        ],
    )

    add_heading_styled(doc, "8 Contact", 2)
    add_p(doc, f"Privacy and support requests: {SUPPORT}")
    add_p(doc, f"User guide: {APP_URL}/setup-guide")
    add_p(doc, f"Terms of Service: {APP_URL}/terms")
    add_p(doc, f"Privacy Policy (this page): {APP_URL}/privacy")

    doc.save(OUT)
    doc.save(OUT2)
    print(OUT)
    print(OUT2)


if __name__ == "__main__":
    build()
