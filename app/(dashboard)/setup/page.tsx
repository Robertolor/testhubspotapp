import Link from "next/link";
import { UNINSTALL_GRACE_WORDS } from "@/lib/tenant/retention";
import { getSession } from "@/lib/auth/session";
import { getSupabase } from "@/lib/db/client";
import { getTenantEntitlement } from "@/lib/billing/entitlement";
import { getListPrice } from "@/lib/billing/checkout-offer";
import type { MindbodyAccount } from "@/lib/db/types";
import { isMindbodyConnected } from "@/lib/mindbody/connection";
import { Card, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default async function SetupPage() {
  const session = await getSession();
  if (!session) return null;

  const [{ data: mindbody }, { data: settings }, entitlement, listPrice] = await Promise.all([
    getSupabase()
      .from("mindbody_accounts")
      // "*" so this keeps working before the site-activation migration is applied.
      .select("*")
      .eq("tenant_id", session.tenantId)
      .maybeSingle(),
    getSupabase()
      .from("sync_settings")
      .select("contacts_enabled, deals_enabled")
      .eq("tenant_id", session.tenantId)
      .single(),
    getTenantEntitlement(session.tenantId),
    getListPrice(),
  ]);

  const steps = [
    {
      done: true,
      title: "Connect HubSpot",
      detail: "OAuth completed for your portal.",
    },
    {
      done: isMindbodyConnected(mindbody as MindbodyAccount | null),
      title: "Connect Mindbody",
      detail:
        "Enter your Site ID in Settings, then the studio owner approves MethodData in Mindbody. No API key or password needed.",
    },
    {
      done: settings?.contacts_enabled || settings?.deals_enabled,
      title: "Enable sync",
      detail: "Turn on contacts and/or deals in settings.",
    },
    {
      done: Boolean(
        entitlement &&
          (entitlement.reason === "trial" ||
            entitlement.reason === "subscription_active" ||
            entitlement.reason === "subscription_past_due")
      ),
      title: "Start billing trial",
      detail: listPrice
        ? `Add a card to start ${listPrice.trialDays} days free. After that Stripe charges ${listPrice.price} unless you cancel. Uninstalling from HubSpot turns off sync; reinstall within ${UNINSTALL_GRACE_WORDS} to keep your settings and this plan.`
        : `Add a card to start your free trial on Billing. Uninstalling from HubSpot turns off sync; reinstall within ${UNINSTALL_GRACE_WORDS} to keep your settings and this plan.`,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-slate-900">Setup</h2>
        <p className="mt-1 text-slate-600">
          Complete these steps to start syncing data between Mindbody and
          HubSpot.
        </p>
      </div>

      <div className="space-y-3">
        {steps.map((step, i) => (
          <Card key={step.title} className="flex gap-4">
            <div
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${step.done ? "bg-brand-accent text-white" : "bg-brand-border text-brand-ink"}`}
            >
              {step.done ? "✓" : i + 1}
            </div>
            <div>
              <CardTitle>{step.title}</CardTitle>
              <p className="mt-1 text-sm text-slate-600">{step.detail}</p>
            </div>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap gap-3">
        <Link href="/settings">
          <Button>
            {mindbody ? "Review settings" : "Configure Mindbody"}
          </Button>
        </Link>
        <Link href="/billing">
          <Button variant="secondary">Billing</Button>
        </Link>
      </div>
    </div>
  );
}
