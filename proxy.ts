import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  RATE_LIMITS,
  clientIp,
  isRateLimited,
  rateLimitResponse,
} from "@/lib/http/rate-limit";
import { isOpsDashboardEnabled, opsCookieName } from "@/lib/ops/config";

const PUBLIC_PATHS = [
  "/",
  "/api/oauth",
  "/api/auth",
  "/api/webhooks",
  "/api/inngest",
  "/oauth",
  "/webhooks",
];

function isPublic(pathname: string): boolean {
  return PUBLIC_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );
}

function isOpsPath(pathname: string): boolean {
  return ["/ops", "/api/ops"].some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );
}

/**
 * Internal /ops area: never uses the studio session. Hidden (404) unless
 * enabled; otherwise needs the operator cookie, except for the login itself.
 * Pages and handlers verify the cookie again (requireOperator).
 */
function opsProxy(request: NextRequest, pathname: string): NextResponse {
  if (!isOpsDashboardEnabled()) {
    return new NextResponse(null, { status: 404 });
  }

  const isLogin = pathname === "/ops/login" || pathname === "/api/ops/login";
  const hasOperatorCookie = Boolean(request.cookies.get(opsCookieName())?.value);

  let response: NextResponse;
  if (isLogin || hasOperatorCookie) {
    response = NextResponse.next();
  } else if (pathname.startsWith("/api/ops")) {
    response = NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  } else {
    response = NextResponse.redirect(new URL("/ops/login", request.url));
  }
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isOpsPath(pathname)) {
    return opsProxy(request, pathname);
  }

  const ip = clientIp(request);

  if (pathname.startsWith("/api/tenants")) {
    if (
      isRateLimited(
        `tenant:${ip}`,
        RATE_LIMITS.tenantApi.limit,
        RATE_LIMITS.tenantApi.windowMs
      )
    ) {
      return rateLimitResponse();
    }
  }

  if (pathname.startsWith("/api/billing")) {
    if (
      isRateLimited(
        `billing:${ip}`,
        RATE_LIMITS.billingApi.limit,
        RATE_LIMITS.billingApi.windowMs
      )
    ) {
      return rateLimitResponse();
    }
  }

  if (isPublic(pathname)) {
    return NextResponse.next();
  }

  const hasSession = Boolean(request.cookies.get("mbs_session")?.value);

  if (!hasSession) {
    if (
      pathname.startsWith("/api/tenants") ||
      pathname.startsWith("/api/billing")
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.searchParams.set("redirect", pathname);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/setup",
    "/setup/:path*",
    "/settings",
    "/settings/:path*",
    "/reports",
    "/reports/:path*",
    "/billing",
    "/billing/:path*",
    "/api/tenants/:path*",
    "/api/billing/:path*",
    "/ops",
    "/ops/:path*",
    "/api/ops/:path*",
  ],
};
