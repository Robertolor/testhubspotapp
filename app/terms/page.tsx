import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";
import { PrintButton } from "@/components/legal/print-button";
import { TermsContent } from "@/components/legal/terms-content";
import { APP_NAME } from "@/lib/brand";
import { TERMS_VERSION_LINE } from "@/lib/legal";

export const metadata: Metadata = {
  title: `Terms and Conditions | ${APP_NAME}`,
  description: `Terms and Conditions for the ${APP_NAME} HubSpot marketplace app`,
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms and Conditions"
      dateLine={TERMS_VERSION_LINE}
      actions={
        <>
          <PrintButton />
          <a
            href="/terms/download"
            download
            className="text-sm font-medium text-brand-link hover:underline"
          >
            Download a copy (.txt)
          </a>
        </>
      }
    >
      <TermsContent />
    </LegalPage>
  );
}
