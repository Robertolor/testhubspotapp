import type { Metadata } from "next";
import {
  LegalLink,
  LegalList,
  LegalPage,
  LegalSection,
  LegalTable,
} from "@/components/legal/legal-page";
import { APP_NAME } from "@/lib/brand";
import {
  BUSINESS_ADDRESS,
  LEGAL_LAST_UPDATED,
  LEGAL_OPERATOR,
} from "@/lib/legal";
import { UNINSTALL_GRACE_WORDS } from "@/lib/tenant/retention";
import { getSupportEmail } from "@/lib/support";

export const metadata: Metadata = {
  title: `Data Processing Addendum | ${APP_NAME}`,
  description: `Data Processing Addendum for the ${APP_NAME} HubSpot marketplace app`,
};

export default function DpaPage() {
  const email = getSupportEmail();
  const mail = <LegalLink href={`mailto:${email}`}>{email}</LegalLink>;
  const terms = <LegalLink href="/terms">Terms</LegalLink>;

  return (
    <LegalPage
      title="Data Processing Addendum"
      dateLine={`Version 1.0 · Last updated ${LEGAL_LAST_UPDATED}`}
    >
      <LegalSection number="1" title="About this addendum">
        <p>
          This Data Processing Addendum (the &ldquo;Addendum&rdquo;) forms part
          of the {APP_NAME}{" "}
          <LegalLink href="/terms">Terms and Conditions</LegalLink> (the
          &ldquo;Terms&rdquo;) between {LEGAL_OPERATOR} (&ldquo;we,&rdquo;
          &ldquo;us,&rdquo; or &ldquo;our&rdquo;), and the business that
          accepted the Terms (&ldquo;you&rdquo; or the &ldquo;Customer&rdquo;).
          You accept this Addendum when you accept the Terms, and no separate
          signature is needed.
        </p>
        <p>
          This Addendum applies where Data Protection Law applies to our
          processing of Customer Personal Data when we provide {APP_NAME} (the
          &ldquo;App&rdquo;). Capitalized words not defined here have the
          meaning given in the Terms.
        </p>
      </LegalSection>

      <LegalSection number="2" title="Definitions">
        <p>
          &ldquo;Customer Personal Data&rdquo; means personal information in
          Customer Data that we process on your behalf through the App.
        </p>
        <p>
          &ldquo;Data Protection Law&rdquo; means the privacy and data
          protection laws that apply to the processing of Customer Personal
          Data, including where applicable the EU General Data Protection
          Regulation (&ldquo;GDPR&rdquo;), the UK GDPR, the Swiss Federal Act on
          Data Protection, and U.S. state privacy laws such as the California
          Consumer Privacy Act (&ldquo;CCPA&rdquo;).
        </p>
        <p>
          &ldquo;Security Incident&rdquo; means a breach of our security that
          leads to the accidental or unlawful destruction, loss, alteration, or
          unauthorized disclosure of or access to Customer Personal Data held by
          the App.
        </p>
        <p>
          &ldquo;Standard Contractual Clauses&rdquo; means the clauses annexed to
          European Commission Implementing Decision (EU) 2021/914.
        </p>
        <p>
          &ldquo;Subprocessor&rdquo; means a third party we engage to process
          Customer Personal Data.
        </p>
        <p>
          &ldquo;Controller,&rdquo; &ldquo;processor,&rdquo; &ldquo;data
          subject,&rdquo; and &ldquo;processing&rdquo; have the meanings given in
          the GDPR. &ldquo;Business&rdquo; and &ldquo;service provider&rdquo;
          have the meanings given in the CCPA.
        </p>
      </LegalSection>

      <LegalSection number="3" title="Roles and scope">
        <p>
          You are the controller (or business) of Customer Personal Data, or a
          processor acting for another controller. We are your processor (or
          service provider). Annex 1 describes the processing.
        </p>
        <p>
          This Addendum does not apply to information we process as a controller
          to manage our relationship with you, such as account, billing, and
          support information. HubSpot, Mindbody, and Stripe provide their
          services to you under your own agreements with them and are not our
          Subprocessors.
        </p>
      </LegalSection>

      <LegalSection number="4" title="Our obligations">
        <p>We will:</p>
        <LegalList>
          <li>
            Process Customer Personal Data only on your documented instructions.
            Your instructions are the Terms, this Addendum, and the settings and
            mappings you configure in the App.
          </li>
          <li>
            Tell you if we believe an instruction breaks Data Protection Law, or
            if a law requires us to process Customer Personal Data in another
            way, unless that law prohibits us from telling you.
          </li>
          <li>
            Ensure that our personnel who can access Customer Personal Data are
            bound by confidentiality obligations.
          </li>
          <li>
            Maintain the security measures described in Annex 2. We may update
            them, provided the overall level of protection does not materially
            decrease.
          </li>
          <li>
            Refer to you any request we receive from an individual about
            Customer Personal Data, and give you reasonable help to respond
            where you cannot do so yourself through the App or your connected
            accounts.
          </li>
          <li>
            Give you reasonable help with data protection impact assessments and
            consultations with regulators that Data Protection Law requires of
            you.
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection number="5" title="Your obligations">
        <p>
          You are responsible for your own compliance with Data Protection Law,
          including having a lawful basis for the processing, giving any
          required notices, and obtaining any required consents. You confirm
          that your instructions comply with Data Protection Law, and you will
          not use the App to process the categories of information that section
          4 of the {terms} prohibits.
        </p>
      </LegalSection>

      <LegalSection number="6" title="Subprocessors">
        <p>
          You give us general authorization to engage Subprocessors. Our current
          Subprocessors are listed in Annex 3. We require each one in writing to
          protect Customer Personal Data to a standard no less protective than
          this Addendum, and we remain responsible to you for its performance.
        </p>
        <p>
          We will give you at least 15 days&rsquo; notice by email before adding
          or replacing a Subprocessor. You may object in writing within that
          period on reasonable data protection grounds. If we cannot resolve your
          objection, your only remedy is to cancel your subscription under
          section 5 of the {terms} before the change takes effect.
        </p>
      </LegalSection>

      <LegalSection number="7" title="Security incidents">
        <p>
          We will notify you without undue delay after we become aware of a
          Security Incident, give you the information we reasonably have about
          what happened and the steps we are taking, and take reasonable steps
          to contain and investigate it. Our notification is not an admission of
          fault or liability. You are responsible for any notices to regulators
          or individuals that Data Protection Law requires of you.
        </p>
      </LegalSection>

      <LegalSection number="8" title="International transfers">
        <p>
          We process Customer Personal Data in the United States and in the
          locations listed in Annex 3. Where Data Protection Law requires a
          transfer mechanism for Customer Personal Data that you transfer to us,
          the following apply and are incorporated into this Addendum. Accepting
          the Terms counts as signing them.
        </p>
        <p>
          <strong className="text-slate-900">European Economic Area.</strong>{" "}
          The Standard Contractual Clauses apply, with you as data exporter and
          us as data importer. Module Two applies where you are a controller,
          and Module Three applies where you are a processor. For those clauses:
        </p>
        <LegalList>
          <li>
            Clause 7 (docking clause) and the optional wording in Clause 11 do
            not apply.
          </li>
          <li>
            Clause 9 uses Option 2 (general written authorization), with the
            notice period in section 6 of this Addendum.
          </li>
          <li>
            Clause 17 uses Option 1 with the law of Ireland, and under Clause 18
            the courts of Ireland resolve disputes.
          </li>
          <li>
            Annexes I, II, and III of the clauses are completed by Annexes 1, 2,
            and 3 of this Addendum. The competent supervisory authority is
            determined under Clause 13.
          </li>
        </LegalList>
        <p>
          <strong className="text-slate-900">United Kingdom.</strong> The UK
          International Data Transfer Addendum to the EU Commission Standard
          Contractual Clauses, version B1.0, applies. Its tables are completed
          with the information in this Addendum and its Annexes, and either
          party may end it as set out in its Section 19.
        </p>
        <p>
          <strong className="text-slate-900">Switzerland.</strong> The Standard
          Contractual Clauses apply as adapted for Swiss law. References to the
          GDPR mean the Swiss Federal Act on Data Protection, references to a
          member state include Switzerland, and the Swiss Federal Data
          Protection and Information Commissioner is the competent supervisory
          authority.
        </p>
      </LegalSection>

      <LegalSection number="9" title="U.S. state privacy laws">
        <p>
          Where U.S. state privacy laws apply, we act as your service provider
          or processor and process Customer Personal Data only for the business
          purpose of providing the App. We will not sell it, share it for
          cross-context behavioral advertising, keep, use, or disclose it
          outside our direct business relationship with you, or combine it with
          personal information from other sources, except as those laws allow.
          We will tell you if we can no longer meet our obligations under those
          laws, and you may then take reasonable steps to stop and remedy any
          unauthorized use.
        </p>
      </LegalSection>

      <LegalSection number="10" title="Demonstrating compliance">
        <p>
          On written request, and no more than once in any 12 months, we will
          give you the information reasonably needed to show that we comply with
          this Addendum, including written answers to a reasonable security
          questionnaire. You may carry out an on-site audit only where Data
          Protection Law or a regulator requires it, or after a Security
          Incident that affected your Customer Personal Data. You must give at
          least 30 days&rsquo; written notice, agree the scope with us in
          advance, keep the results confidential, and pay your own costs and our
          reasonable costs.
        </p>
      </LegalSection>

      <LegalSection number="11" title="Return and deletion">
        <p>
          You can obtain Customer Personal Data from your connected HubSpot and
          Mindbody accounts at any time. You can delete Customer Personal Data
          held by the App at any time with Delete my data in the App&rsquo;s
          Settings, which deletes it immediately. If you uninstall the App, we
          delete Customer Personal Data held by the App {UNINSTALL_GRACE_WORDS}{" "}
          after we detect the uninstall.
        </p>
        <p>
          After termination, we act on export and deletion requests as section
          10 of the {terms} describes, and we delete Customer Personal Data held
          by the App within 30 days after you ask us to, and in any case within
          90 days after termination. Copies in backups are overwritten on our
          normal backup cycle. We may keep Customer Personal Data longer only
          where the law requires it, and this Addendum continues to protect it
          while we do.
        </p>
      </LegalSection>

      <LegalSection number="12" title="Liability and general terms">
        <p>
          Each party&rsquo;s liability under this Addendum, including under the
          Standard Contractual Clauses as between the parties, is subject to the
          exclusions and limits in section 12 of the {terms}. Nothing in this
          Addendum limits a data subject&rsquo;s rights under the Standard
          Contractual Clauses or Data Protection Law.
        </p>
        <p>
          This Addendum lasts for as long as we process Customer Personal Data
          on your behalf. If it conflicts with the Terms on a data protection
          matter, this Addendum prevails, and if the Standard Contractual Clauses
          conflict with either, the Standard Contractual Clauses prevail. Except
          as the Standard Contractual Clauses require, this Addendum is governed
          by the law and courts stated in section 14 of the {terms}. We may update
          this Addendum in the way the Terms describe for changes to the Terms.
        </p>
      </LegalSection>

      <LegalSection title="Annex 1: Details of the processing">
        <LegalTable
          headers={["Item", "Description"]}
          rows={[
            [
              "Data exporter",
              "The Customer that accepted the Terms, at the contact details in its account, acting as controller or processor.",
            ],
            [
              "Data importer",
              <>
                {LEGAL_OPERATOR}, {BUSINESS_ADDRESS}, acting as processor.
                Contact: {mail}.
              </>,
            ],
            [
              "Purpose and nature",
              "Providing the App: receiving, transforming, transmitting, temporarily storing, and deleting the records the Customer selects for synchronization between its Mindbody site and its HubSpot portal, and storing configuration, record identifiers, and logs.",
            ],
            [
              "Data subjects",
              "The Customer’s clients, members, prospects, and contacts, and the Customer’s staff whose details appear in synchronized records.",
            ],
            [
              "Types of personal data",
              "Contact and client details such as name, email, phone, and address; mapped custom properties; and sale, contract, appointment, visit, deal, and line item information. The specific fields depend on the records and mappings the Customer selects.",
            ],
            [
              "Sensitive data",
              "None intended. The Terms prohibit using the App to synchronize health or medical records, payment card numbers, bank account details, or government identification numbers.",
            ],
            [
              "Frequency and duration",
              "Continuous while the App is connected, followed by the deletion periods in section 11 of this Addendum.",
            ],
            [
              "Transfers to Subprocessors",
              "As listed in Annex 3, for hosting, storage, and job processing, for the duration above.",
            ],
          ]}
        />
      </LegalSection>

      <LegalSection title="Annex 2: Security measures">
        <LegalList>
          <li>
            Encryption at rest of connection secrets, including OAuth tokens, API
            keys, staff passwords, authentication tokens, and webhook signature
            keys.
          </li>
          <li>
            Encryption of data in transit between the App, its providers, and the
            connected platforms using TLS.
          </li>
          <li>Logical separation of each Customer&rsquo;s data within the App.</li>
          <li>
            Hosting with established cloud providers that maintain their own
            physical and environmental security.
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection title="Annex 3: Subprocessors">
        <LegalTable
          headers={["Subprocessor", "Service", "Processing location"]}
          rows={[
            ["Vercel Inc.", "Application hosting.", "Washington, D.C., United States"],
            ["Supabase, Inc.", "Application database.", "Oregon, United States"],
            [
              "Amazon Web Services, Inc.",
              "Queued job processing through SQS and Lambda.",
              "Northern Virginia, United States",
            ],
          ]}
        />
      </LegalSection>
    </LegalPage>
  );
}
