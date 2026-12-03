import { NextRequest, NextResponse } from "next/server";
import { runInBackground } from "@/lib/background";
import { getSession } from "@/lib/auth/session";
import { requireBillingEntitlement } from "@/lib/billing/require";
import {
  requireMindbodyConfigured,
  requireMindbodySyncNotLockedDown,
} from "@/lib/mindbody/require";
import { dispatchTestSync } from "@/lib/queue/dispatch";
import { parseSyncEntityType } from "@/lib/sync/entity-type";
import { TEST_SYNC_RECORD_LIMIT } from "@/lib/sync/test-sync";
import { logAppError } from "@/lib/log/safe";
import { requireSyncNotPaused } from "@/lib/ops/require";

/** Deal test sync can exceed 60s (sales + line items + appointments). */
export const maxDuration = 300;

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ tenantId: string }> }
) {
  try {
    const { tenantId } = await params;
    const session = await getSession();
    if (!session || session.tenantId !== tenantId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const denied = await requireBillingEntitlement(tenantId);
    if (denied) return denied;

    const paused = requireSyncNotPaused();
    if (paused) return paused;

    const mindbodyDenied = await requireMindbodyConfigured(tenantId);
    if (mindbodyDenied) return mindbodyDenied;

    const locked = await requireMindbodySyncNotLockedDown(tenantId);
    if (locked) return locked;

    const body = (await request.json()) as { entityType?: unknown };
    const entityType = parseSyncEntityType(body.entityType);
    if (!entityType) {
      return NextResponse.json(
        { error: "entityType must be contact, deal, or line_item" },
        { status: 400 }
      );
    }

    runInBackground(dispatchTestSync(tenantId, entityType));

    return NextResponse.json({
      ok: true,
      message: `Started a small ${entityType} sync (up to ${TEST_SYNC_RECORD_LIMIT} records). Check Reports for progress.`,
    });
  } catch (e) {
    logAppError("test_sync_route", e);
    return NextResponse.json(
      {
        error:
          e instanceof Error ? e.message : "Could not start the sync",
      },
      { status: 500 }
    );
  }
}
