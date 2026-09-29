import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  RATE_LIMITS,
  clientIp,
  isRateLimited,
  rateLimitResponse,
} from "@/lib/http/rate-limit";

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

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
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
  ],
};
