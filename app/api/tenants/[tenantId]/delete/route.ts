import { NextRequest, NextResponse } from "next/server";
import { attachClearedSessionCookie, getSession } from "@/lib/auth/session";
import { logAppError } from "@/lib/log/safe";
import { deleteTenantData } from "@/lib/tenant/delete";

export const dynamic = "force-dynamic";

/**
 * Settings → "Delete my data". Deletes everything this app stores for the
 * portal and cancels Stripe immediately. HubSpot and Mindbody records stay.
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

  const body = (await request.json().catch(() => null)) as {
    confirm?: string;
  } | null;
  if (body?.confirm !== "DELETE") {
    return NextResponse.json(
      { error: "Confirmation missing" },
      { status: 400 }
    );
  }

  try {
    await deleteTenantData(tenantId, "customer_request");
  } catch (error) {
    logAppError("tenant_delete", error, { tenantId });
    return NextResponse.json(
      {
        error:
          "We could not delete your data. Nothing was removed from HubSpot. Please try again or email support.",
      },
      { status: 500 }
    );
  }

  return attachClearedSessionCookie(
    NextResponse.json({ ok: true, redirect: "/?deleted=1" })
  );
}
