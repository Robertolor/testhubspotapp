import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { getSupabase } from "@/lib/db/client";
import { logAppError, logAppWarn } from "@/lib/log/safe";
import { requestMindbodyActivation } from "@/lib/mindbody/activation";
import {
  SITE_ALREADY_CONNECTED_MESSAGE,
  isSiteHeldByAnotherTenant,
  isSiteUniqueViolation,
} from "@/lib/mindbody/site-claim";
import { withMindbodyUsage } from "@/lib/mindbody/usage-context";

export const dynamic = "force-dynamic";

/**
 * Start Mindbody site activation: save the Site ID (no API key, no staff login)
 * and return Mindbody's approval link and code for the studio owner.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await params;
  const session = await getSession();
  if (!session || session.tenantId !== tenantId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as { siteId?: unknown } | null;
  const siteId = Number(body?.siteId);
  if (!Number.isInteger(siteId) || siteId === 0) {
    return NextResponse.json({ error: "Enter your Mindbody Site ID (a number)." }, { status: 400 });
  }

  try {
    // One HubSpot portal per Mindbody site (sandbox -99 excepted).
    if (await isSiteHeldByAnotherTenant(siteId, tenantId, "new-claim")) {
      logAppWarn("mindbody_activation", { tenantId, siteId, outcome: "site_held_by_other_tenant" });
      return NextResponse.json({ error: SITE_ALREADY_CONNECTED_MESSAGE }, { status: 409 });
    }

    // Switching to activation removes any legacy pasted key and staff login, and
    // the previous site's name (the check looks the name up again once approved).
    const { error } = await getSupabase()
      .from("mindbody_accounts")
      .upsert(
        {
          tenant_id: tenantId,
          site_id: siteId,
          connection_mode: "activation",
          activated_at: null,
          api_key_encrypted: null,
          staff_username: null,
          staff_password_encrypted: null,
          access_token_encrypted: null,
          oauth_expires_at: null,
          site_name: null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "tenant_id" }
      );
    if (isSiteUniqueViolation(error)) {
      return NextResponse.json({ error: SITE_ALREADY_CONNECTED_MESSAGE }, { status: 409 });
    }
    if (error) throw error;

    const result = await withMindbodyUsage({ trigger: "activation", tenantId }, () =>
      requestMindbodyActivation(siteId)
    );
    if (!result.ok) {
      // The Site ID is saved; the owner may already have approved us (or it is the sandbox).
      return NextResponse.json({ ok: true, siteId, activation: null, warning: result.message });
    }
    return NextResponse.json({ ok: true, siteId, activation: result.activation });
  } catch (error) {
    logAppError("mindbody_activation", error, { tenantId });
    return NextResponse.json(
      { error: "Could not start Mindbody approval. Please try again." },
      { status: 500 }
    );
  }
}
