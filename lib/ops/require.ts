import { NextResponse } from "next/server";
import { isSyncPaused, SyncPausedError } from "@/lib/ops/switches";

/** Tenant-triggered sync routes: tell the customer sync is paused instead of silently doing nothing. */
export function requireSyncNotPaused(): NextResponse | null {
  if (!isSyncPaused()) return null;
  return NextResponse.json(
    { error: new SyncPausedError().message },
    { status: 503 }
  );
}
