import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/db/client";
import { isAuthorizedCron } from "@/lib/http/cron-auth";
import { logAppError } from "@/lib/log/safe";

export const dynamic = "force-dynamic";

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
