import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { requireBillingEntitlement } from "@/lib/billing/require";
import {
  requireMindbodyConfigured,
  requireMindbodySyncNotLockedDown,
} from "@/lib/mindbody/require";
import { dispatchBackfill } from "@/lib/queue/dispatch";
import { requireSyncNotPaused } from "@/lib/ops/require";
import { parseSyncEntityType } from "@/lib/sync/entity-type";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ tenantId: string }> }
) {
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

  await dispatchBackfill(tenantId, entityType);

  return NextResponse.json({
    ok: true,
    message: `Started a full ${entityType} sync. Check Reports for progress.`,
  });
}
