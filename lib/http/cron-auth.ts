import type { NextRequest } from "next/server";

function isProductionRuntime(): boolean {
  return process.env.VERCEL_ENV === "production";
}

/**
 * Strict check for crons that change data. Vercel Cron sends
 * `Authorization: Bearer $CRON_SECRET` when CRON_SECRET is set on the project;
 * the x-vercel-cron header alone is not trusted. Without the secret, only
 * non-production runtimes are allowed (local dev).
 */
export function hasCronSecret(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return !isProductionRuntime();
  const auth = request.headers.get("authorization") ?? "";
  return auth === `Bearer ${secret}`;
}

/** Vercel Cron sends x-vercel-cron; manual calls must present CRON_SECRET in production. */
export function isAuthorizedCron(request: NextRequest): boolean {
  if (request.headers.get("x-vercel-cron") === "1") return true;
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return !isProductionRuntime();
  const auth = request.headers.get("authorization") ?? "";
  return auth === `Bearer ${secret}`;
}
