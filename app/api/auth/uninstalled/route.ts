import { NextRequest, NextResponse } from "next/server";
import { attachClearedSessionCookie } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/** Clears the session. ?reason=deleted is used when the tenant's data was deleted. */
export async function GET(request: NextRequest) {
  const deleted = request.nextUrl.searchParams.get("reason") === "deleted";
  const url = request.nextUrl.clone();
  url.pathname = "/";
  url.search = deleted ? "?deleted=1" : "?error=uninstalled";
  const response = NextResponse.redirect(url);
  attachClearedSessionCookie(response);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
