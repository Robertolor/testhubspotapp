import { NextRequest, NextResponse } from "next/server";
import {
  newOperatorSession,
  operatorSecretProblem,
  setOperatorCookie,
  verifyOperatorPassword,
} from "@/lib/auth/operator";
import { clientIp, isRateLimited } from "@/lib/http/rate-limit";
import { logAppInfo, logAppWarn } from "@/lib/log/safe";
import { isOpsDashboardEnabled, OPS_LOGIN_LIMIT } from "@/lib/ops/config";

function backToLogin(
  request: NextRequest,
  error: "invalid" | "locked" | "setup" | "secret"
): NextResponse {
  const url = new URL("/ops/login", request.url);
  url.searchParams.set("error", error);
  return NextResponse.redirect(url, 303);
}

/** Same-origin form posts only (the login form on /ops/login). */
function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
}

export async function POST(request: NextRequest) {
  if (!isOpsDashboardEnabled()) {
    return new NextResponse(null, { status: 404 });
  }
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const ip = clientIp(request);
  if (isRateLimited(`ops-login:${ip}`, OPS_LOGIN_LIMIT.limit, OPS_LOGIN_LIMIT.windowMs)) {
    logAppWarn("ops_access", { outcome: "login_locked", ip });
    return backToLogin(request, "locked");
  }

  const hash = process.env.OPS_ADMIN_PASSWORD_HASH;
  if (!hash) {
    logAppWarn("ops_access", { outcome: "login_not_configured", message: "OPS_ADMIN_PASSWORD_HASH is not set" });
    return backToLogin(request, "setup");
  }
  const secretProblem = operatorSecretProblem();
  if (secretProblem) {
    logAppWarn("ops_access", { outcome: "login_not_configured", message: secretProblem });
    return backToLogin(request, "secret");
  }

  const form = await request.formData().catch(() => null);
  const password = form?.get("password");
  if (typeof password !== "string" || !verifyOperatorPassword(password, hash)) {
    logAppWarn("ops_access", { outcome: "login_failed", ip });
    return backToLogin(request, "invalid");
  }

  const session = newOperatorSession();
  const response = NextResponse.redirect(new URL("/ops", request.url), 303);
  setOperatorCookie(response, session);
  logAppInfo("ops_access", { outcome: "login", ip, sid: session.sid });
  return response;
}
