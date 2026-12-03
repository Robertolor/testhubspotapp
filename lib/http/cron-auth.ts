import { timingSafeEqual } from "crypto";
import type { NextRequest } from "next/server";

/**
 * Without CRON_SECRET, cron routes are open only for local development
 * (`next dev` has no VERCEL_ENV; `vercel dev` sets "development"). Preview and
 * production deployments fail closed. Vercel only runs crons on production.
 */
function isLocalDevelopment(): boolean {
  const env = process.env.VERCEL_ENV?.trim();
  return !env || env === "development";
}

function bearerMatches(request: NextRequest, secret: string): boolean {
  const auth = request.headers.get("authorization") ?? "";
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(auth);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/**
 * Strict check for crons that change data. Vercel Cron sends
 * `Authorization: Bearer $CRON_SECRET` when CRON_SECRET is set on the project;
 * the x-vercel-cron header alone is not trusted.
 */
export function hasCronSecret(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return isLocalDevelopment();
  return bearerMatches(request, secret);
}

/**
 * Health ping only (read-only DB ping that keeps Supabase awake). Also accepts
 * the x-vercel-cron header, so the daily ping keeps working even where
 * CRON_SECRET is not set. Never use this for crons that change data.
 */
export function isAuthorizedCron(request: NextRequest): boolean {
  if (request.headers.get("x-vercel-cron") === "1") return true;
  return hasCronSecret(request);
}
