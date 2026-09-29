import { timingSafeEqual } from "crypto";

export const OAUTH_STATE_COOKIE = "mbs_oauth_state";
const OAUTH_STATE_MAX_AGE_SEC = 10 * 60;

export function oauthStateCookieOptions(maxAge = OAUTH_STATE_MAX_AGE_SEC) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

export function oauthStateMatches(
  expected: string | undefined,
  provided: string | undefined
): boolean {
  if (!expected || !provided) return false;
  const left = Buffer.from(expected);
  const right = Buffer.from(provided);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}
