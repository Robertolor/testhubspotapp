import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/db/client";
import { logAppError } from "@/lib/log/safe";

export const dynamic = "force-dynamic";

function isProductionRuntime(): boolean {
  return process.env.VERCEL_ENV === "production";
}

function isAuthorizedCron(request: NextRequest): boolean {
  if (request.headers.get("x-vercel-cron") === "1") return true;
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return !isProductionRuntime();
  const auth = request.headers.get("authorization") ?? "";
  return auth === `Bearer ${secret}`;
}

/**
 * Lightweight DB ping so a Free-plan Supabase project does not pause.
 * Vercel Cron hits this daily. In production, anonymous GETs are rejected
 * unless CRON_SECRET is presented; Vercel Cron still uses x-vercel-cron.
 */
export async function GET(request: NextRequest) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { error } = await getSupabase()
      .from("tenants")
      .select("id")
      .limit(1)
      .maybeSingle();

    if (error) {
      logAppError("health", error);
      return NextResponse.json({ ok: false }, { status: 503 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    logAppError("health", error);
    return NextResponse.json({ ok: false }, { status: 503 });
  }
}
