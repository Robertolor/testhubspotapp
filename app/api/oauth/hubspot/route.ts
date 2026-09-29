import { randomBytes } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/db/client";
import { buildHubspotAuthorizeUrl } from "@/lib/hubspot/oauth";
import {
  OAUTH_STATE_COOKIE,
  oauthStateCookieOptions,
} from "@/lib/auth/oauth-state";
import { RATE_LIMITS, limitOrReject } from "@/lib/http/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const limited = limitOrReject(
    request,
    "oauth",
    RATE_LIMITS.oauthStart.limit,
    RATE_LIMITS.oauthStart.windowMs
  );
  if (limited) return limited;

  const state = randomBytes(24).toString("hex");
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

  const { error } = await getSupabase().from("oauth_states").insert({
    state,
    tenant_id: null,
    redirect_after: "/setup",
    expires_at: expiresAt,
  });

  if (error) {
    return NextResponse.json(
      { error: "Failed to start OAuth" },
      { status: 500 }
    );
  }

  const response = NextResponse.redirect(buildHubspotAuthorizeUrl(state));
  response.headers.set("Cache-Control", "no-store");
  response.cookies.set(OAUTH_STATE_COOKIE, state, oauthStateCookieOptions());
  return response;
}
