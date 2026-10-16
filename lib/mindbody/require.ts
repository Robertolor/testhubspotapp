import { NextResponse } from "next/server";
import { getMindbodyAccountByTenant } from "@/lib/mindbody/client";
import {
  isMindbodySiteLockedDown,
  lockdownSkipMessage,
} from "@/lib/mindbody/lockdown";
import type { MindbodyAccount } from "@/lib/db/types";
import { isMindbodyConnected } from "@/lib/mindbody/connection";

export function isMindbodyReadyForSync(
  account: MindbodyAccount | null | undefined
): boolean {
  return isMindbodyConnected(account);
}

export async function requireMindbodyConfigured(
  tenantId: string
): Promise<NextResponse | null> {
  const account = await getMindbodyAccountByTenant(tenantId);
  if (isMindbodyReadyForSync(account)) return null;

  return NextResponse.json(
    {
      error:
        "Mindbody is not connected yet. Enter your Site ID in Settings and approve MethodData in Mindbody.",
      settingsPath: "/settings",
    },
    { status: 400 }
  );
}

export async function requireMindbodySyncNotLockedDown(
  tenantId: string
): Promise<NextResponse | null> {
  const account = await getMindbodyAccountByTenant(tenantId);
  if (!account || !isMindbodySiteLockedDown(account.site_id)) return null;

  return NextResponse.json(
    { error: lockdownSkipMessage(account.site_id) },
    { status: 403 }
  );
}
