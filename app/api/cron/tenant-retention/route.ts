import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/db/client";
import { hasCronSecret } from "@/lib/http/cron-auth";
import {
  getHubspotAccountByTenant,
  getValidAccessToken,
  isHubspotInstallRevokedError,
} from "@/lib/hubspot/tokens";
import { errorMessage, logAppError, logAppInfo, logAppWarn } from "@/lib/log/safe";
import { isRetentionPaused } from "@/lib/ops/switches";
import {
  clearTenantUninstalled,
  deleteTenantData,
  uninstallGraceCutoff,
} from "@/lib/tenant/delete";
import { shouldBrakeAutoDeletion } from "@/lib/tenant/retention";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const PROBE_PAGE_SIZE = 200;
/** Leave time for the deletion step within maxDuration. */
const PROBE_TIME_BUDGET_MS = 180_000;

/**
 * Daily. HubSpot sends no uninstall event, so:
 * 1. Probe installed tenants' HubSpot tokens. A revoked refresh token stamps
 *    tenants.uninstalled_at (inside getValidAccessToken).
 * 2. Delete tenants whose uninstall is older than the grace period, unless
 *    RETENTION_PAUSED is on (evidence hold during an incident). Each token is
 *    checked again first, and the run stops if too many are due at once
 *    (shouldBrakeAutoDeletion: a wrong HubSpot secret looks like mass uninstall).
 */
export async function GET(request: NextRequest) {
  if (!hasCronSecret(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const startedAt = Date.now();
  const supabase = getSupabase();
  let probed = 0;
  let newlyUninstalled = 0;
  let deleted = 0;
  let failed = 0;

  try {
    // Keyset pages over every installed tenant, so none is skipped as the set grows.
    const installed: { id: string }[] = [];
    let lastId: string | null = null;
    for (;;) {
      let page = supabase
        .from("tenants")
        .select("id")
        .is("uninstalled_at", null)
        .order("id", { ascending: true })
        .limit(PROBE_PAGE_SIZE);
      if (lastId) page = page.gt("id", lastId);
      const { data, error: installedError } = await page;
      if (installedError) throw installedError;
      installed.push(...((data ?? []) as { id: string }[]));
      if (!data || data.length < PROBE_PAGE_SIZE) break;
      lastId = data[data.length - 1].id as string;
    }

    // Start at a different point each day so a time-budget cut never skips the same tenants.
    const day = Math.floor(startedAt / (24 * 60 * 60 * 1000));
    const start = installed.length ? (day * PROBE_PAGE_SIZE) % installed.length : 0;
    const ordered = [...installed.slice(start), ...installed.slice(0, start)];

    let probeDeferred = 0;
    for (const tenant of ordered) {
      if (Date.now() - startedAt > PROBE_TIME_BUDGET_MS) {
        probeDeferred += 1;
        continue;
      }
      const account = await getHubspotAccountByTenant(tenant.id as string);
      if (!account) continue;
      probed += 1;
      try {
        await getValidAccessToken(account);
      } catch (error) {
        if (isHubspotInstallRevokedError(error)) {
          newlyUninstalled += 1;
        } else {
          logAppWarn("tenant_retention", {
            tenantId: tenant.id as string,
            outcome: "probe_failed",
            message: errorMessage(error),
          });
        }
      }
    }

    if (probeDeferred > 0) {
      logAppWarn("tenant_retention", { outcome: "probe_time_budget_reached", probed, probeDeferred });
    }

    if (isRetentionPaused()) {
      logAppInfo("tenant_retention", {
        probed,
        newlyUninstalled,
        outcome: "deletion_skipped_retention_paused",
      });
      return NextResponse.json({ ok: true, probed, newlyUninstalled, deleted: 0, retentionPaused: true });
    }

    const { data: expired, error: expiredError } = await supabase
      .from("tenants")
      .select("id")
      .not("uninstalled_at", "is", null)
      .lt("uninstalled_at", uninstallGraceCutoff().toISOString());
    if (expiredError) throw expiredError;

    const { count: totalTenants, error: countError } = await supabase
      .from("tenants")
      .select("id", { count: "exact", head: true });
    if (countError) throw countError;

    const pendingDeletions = expired?.length ?? 0;
    if (shouldBrakeAutoDeletion({ pendingDeletions, totalTenants: totalTenants ?? 0 })) {
      logAppError(
        "tenant_retention",
        new Error("Too many tenants due for automatic deletion; check HubSpot client id/secret before deleting anything"),
        { outcome: "deletion_brake", pendingDeletions, totalTenants: totalTenants ?? 0 }
      );
      return NextResponse.json(
        { ok: false, probed, newlyUninstalled, deleted: 0, brake: true, pendingDeletions },
        { status: 500 }
      );
    }

    for (const tenant of expired ?? []) {
      const tenantId = tenant.id as string;
      // Second look right before deleting: a working token means the app is installed.
      const account = await getHubspotAccountByTenant(tenantId);
      if (account) {
        try {
          await getValidAccessToken(account);
          await clearTenantUninstalled(tenantId);
          logAppWarn("tenant_retention", { tenantId, outcome: "token_works_again_kept" });
          continue;
        } catch (error) {
          if (!isHubspotInstallRevokedError(error)) {
            logAppWarn("tenant_retention", {
              tenantId,
              outcome: "recheck_failed_skipped",
              message: errorMessage(error),
            });
            continue;
          }
        }
      }

      try {
        const result = await deleteTenantData(
          tenantId,
          "uninstall_grace_expired"
        );
        if (result.deleted) deleted += 1;
      } catch (error) {
        failed += 1;
        logAppError("tenant_retention", error, { tenantId });
      }
    }
  } catch (error) {
    logAppError("tenant_retention", error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }

  logAppInfo("tenant_retention", { probed, newlyUninstalled, deleted, failed });
  return NextResponse.json({ ok: failed === 0, probed, newlyUninstalled, deleted, failed });
}
