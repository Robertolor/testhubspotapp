import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

function prune(now: number): void {
  if (buckets.size < 2000) return;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

export function clientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 128);
  }
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real.slice(0, 128);
  return "unknown";
}

export function isRateLimited(
  key: string,
  limit: number,
  windowMs: number
): boolean {
  const now = Date.now();
  prune(now);
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  }
  bucket.count += 1;
  return bucket.count > limit;
}

export function rateLimitResponse(): NextResponse {
  return NextResponse.json(
    { error: "Too many requests" },
    { status: 429, headers: { "Retry-After": "60" } }
  );
}

export function limitOrReject(
  request: NextRequest,
  prefix: string,
  limit: number,
  windowMs: number
): NextResponse | null {
  if (isRateLimited(`${prefix}:${clientIp(request)}`, limit, windowMs)) {
    return rateLimitResponse();
  }
  return null;
}

export const RATE_LIMITS = {
  tenantApi: { limit: 120, windowMs: 60_000 },
  billingApi: { limit: 30, windowMs: 60_000 },
  oauthStart: { limit: 20, windowMs: 60_000 },
  webhook: { limit: 600, windowMs: 60_000 },
} as const;
