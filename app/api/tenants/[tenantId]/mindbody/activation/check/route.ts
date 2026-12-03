import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { getSupabase } from "@/lib/db/client";
import { logAppError, logAppWarn } from "@/lib/log/safe";
import { verifyMindbodyActivation } from "@/lib/mindbody/activation";
import { getMindbodyAccountByTenant } from "@/lib/mindbody/client";
import { isActivationAccount } from "@/lib/mindbody/connection";
import { getStudioNameForTerms } from "@/lib/mindbody/site-name";
import {
  SITE_ALREADY_CONNECTED_MESSAGE,
  isSiteHeldByAnotherTenant,
} from "@/lib/mindbody/site-claim";
import { withMindbodyUsage } from "@/lib/mindbody/usage-context";
import { ensureMindbodyWebhookSubscription } from "@/lib/mindbody/webhooks-subscribe";

export const dynamic = "force-dynamic";

/** "Check connection": has the studio owner approved MethodData for this site? */
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await params;
  const session = await getSession();
  if (!session || session.tenantId !== tenantId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Every Mindbody call a check makes (token, client probe, webhooks) is metered as activation.
  return withMindbodyUsage({ trigger: "activation", tenantId }, () => checkActivation(tenantId));
}

async function checkActivation(tenantId: string) {
  try {
    const account = await getMindbodyAccountByTenant(tenantId);
    if (!account || !isActivationAccount(account)) {
      return NextResponse.json(
        { error: "Enter your Mindbody Site ID and request the approval link first." },
        { status: 400 }
      );
    }

    // One HubSpot portal per Mindbody site: the portal that connected first keeps
    // it; a later one is refused before any Mindbody call (sandbox -99 excepted).
    if (await isSiteHeldByAnotherTenant(account.site_id, tenantId, "first-wins")) {
      logAppWarn("mindbody_activation", {
        tenantId,
        siteId: account.site_id,
        outcome: "site_held_by_other_tenant",
      });
      return NextResponse.json({ error: SITE_ALREADY_CONNECTED_MESSAGE }, { status: 409 });
    }

    const result = await verifyMindbodyActivation(account.site_id);
    if (!result.ok) {
      return NextResponse.json({ ok: true, connected: false, message: result.message });
    }

    const now = new Date().toISOString();
    const { error } = await getSupabase()
      .from("mindbody_accounts")
      .update({ activated_at: account.activated_at ?? now, updated_at: now })
      .eq("tenant_id", tenantId);
    if (error) throw error;

    let webhookWarning: string | undefined;
    try {
      await ensureMindbodyWebhookSubscription(tenantId, account.site_id);
    } catch (e) {
      webhookWarning = e instanceof Error ? e.message : "Mindbody webhook subscription failed";
      logAppWarn("mindbody_activation", { tenantId, outcome: "webhook_subscribe_failed" });
    }

    // Save the studio name for the Terms pop-up now that we have access. Best
    // effort, capped at 5 seconds, and skipped once a name is saved.
    try {
      await getStudioNameForTerms(tenantId);
    } catch {
      logAppWarn("mindbody_activation", { tenantId, outcome: "site_name_failed" });
    }

    return NextResponse.json({ ok: true, connected: true, message: result.message, webhookWarning });
  } catch (error) {
    logAppError("mindbody_activation_check", error, { tenantId });
    return NextResponse.json(
      { error: "Could not check the Mindbody connection. Please try again." },
      { status: 500 }
    );
  }
}
