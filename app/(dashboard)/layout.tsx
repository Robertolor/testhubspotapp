import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { BillingBanner } from "@/components/billing-banner";
import { DashboardNav } from "@/components/dashboard-nav";
import { APP_NAME } from "@/lib/brand";
import { getSupabase } from "@/lib/db/client";
import {
  getHubspotAccountByTenant,
  getValidAccessToken,
  isHubspotInstallRevokedError,
} from "@/lib/hubspot/tokens";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) {
    redirect("/");
  }

  const hubspot = await getHubspotAccountByTenant(session.tenantId);
  if (!hubspot) {
    // Delete my data on another device leaves this cookie valid for a missing tenant.
    const { data: tenant } = await getSupabase()
      .from("tenants")
      .select("id")
      .eq("id", session.tenantId)
      .maybeSingle();
    if (!tenant) {
      redirect("/api/auth/uninstalled?reason=deleted");
    }
  } else {
    try {
      await getValidAccessToken(hubspot);
    } catch (error) {
      if (isHubspotInstallRevokedError(error)) {
        redirect("/api/auth/uninstalled");
      }
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-brand-paper">
      <header className="border-b border-brand-border bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-6 py-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-muted">
              Marketplace app
            </p>
            <h1 className="text-base font-semibold text-brand-ink">
              {APP_NAME}
            </h1>
          </div>
          <p className="shrink-0 text-sm text-brand-muted">
            Portal {session.portalId}
          </p>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-6 py-6">
        <DashboardNav />
        <div className="mt-6 min-w-0">
          <BillingBanner tenantId={session.tenantId} />
          {children}
        </div>
      </main>
    </div>
  );
}
