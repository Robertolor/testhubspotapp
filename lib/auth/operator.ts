import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { NextResponse } from "next/server";
import { logAppInfo } from "@/lib/log/safe";
import { opsCookieName, OPS_SESSION_MAX_AGE_SEC } from "@/lib/ops/config";

/**
 * Operator (Method Data staff) sign-in for /ops. Deliberately separate from
 * the studio session in lib/auth/session.ts: its own cookie, its own secret,
 * and a shared admin password whose scrypt hash lives in
 * OPS_ADMIN_PASSWORD_HASH (made with scripts/ops-hash-password.ts).
 */

const HASH_PREFIX = "scrypt";
const KEY_LENGTH = 32;
const DEFAULT_COST = { N: 16384, r: 8, p: 1 } as const;

/** "scrypt:N:r:p:salt:hash" (base64url). Colons, not $, so .env files don't expand it. */
export function hashOperatorPassword(
  password: string,
  cost: { N: number; r: number; p: number } = DEFAULT_COST
): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, KEY_LENGTH, cost);
  return [
    HASH_PREFIX,
    cost.N,
    cost.r,
    cost.p,
    salt.toString("base64url"),
    hash.toString("base64url"),
  ].join(":");
}

export function verifyOperatorPassword(password: string, stored: string | undefined): boolean {
  if (!stored || !password) return false;
  const [prefix, n, r, p, salt, hash] = stored.trim().split(":");
  if (prefix !== HASH_PREFIX || !salt || !hash) return false;
  const cost = { N: Number(n), r: Number(r), p: Number(p) };
  if (![cost.N, cost.r, cost.p].every((value) => Number.isInteger(value) && value > 0)) {
    return false;
  }
  try {
    const expected = Buffer.from(hash, "base64url");
    const actual = scryptSync(password, Buffer.from(salt, "base64url"), expected.length, {
      ...cost,
      maxmem: 64 * 1024 * 1024,
    });
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

export interface OperatorSession {
  role: "operator";
  /** Random per sign-in, so the access log can tell sessions apart. */
  sid: string;
  exp: number;
}

/** What's wrong with OPS_SESSION_SECRET, or null when it can sign sessions. Never the value. */
export function operatorSecretProblem(): string | null {
  const secret = process.env.OPS_SESSION_SECRET;
  if (!secret) return "OPS_SESSION_SECRET is not set";
  if (secret.length < 32) return `OPS_SESSION_SECRET is ${secret.length} characters; it needs at least 32`;
  if (secret === process.env.SESSION_SECRET) return "OPS_SESSION_SECRET must differ from SESSION_SECRET";
  return null;
}

function getSecret(): string {
  const problem = operatorSecretProblem();
  if (problem) throw new Error(problem);
  return process.env.OPS_SESSION_SECRET!;
}

function sign(body: string): string {
  return createHmac("sha256", getSecret()).update(`ops.${body}`).digest("base64url");
}

export function encodeOperatorSession(session: OperatorSession): string {
  const body = Buffer.from(JSON.stringify(session)).toString("base64url");
  return `${body}.${sign(body)}`;
}

export function decodeOperatorSession(token: string | undefined): OperatorSession | null {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(sign(body));
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as OperatorSession;
    if (payload.role !== "operator" || typeof payload.exp !== "number") return null;
    if (payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

export function newOperatorSession(): OperatorSession {
  return {
    role: "operator",
    sid: randomBytes(9).toString("base64url"),
    exp: Date.now() + OPS_SESSION_MAX_AGE_SEC * 1000,
  };
}

function operatorCookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict" as const,
    path: "/",
    maxAge,
  };
}

export function setOperatorCookie(response: NextResponse, session: OperatorSession): void {
  response.cookies.set(
    opsCookieName(),
    encodeOperatorSession(session),
    operatorCookieOptions(OPS_SESSION_MAX_AGE_SEC)
  );
}

export function clearOperatorCookie(response: NextResponse): void {
  response.cookies.set(opsCookieName(), "", operatorCookieOptions(0));
}

export async function getOperatorSession(): Promise<OperatorSession | null> {
  const store = await cookies();
  return decodeOperatorSession(store.get(opsCookieName())?.value);
}

/** For /ops pages: the operator session, or a redirect to the login page. Logs the view. */
export async function requireOperator(path: string): Promise<OperatorSession> {
  const session = await getOperatorSession();
  if (!session) redirect("/ops/login");
  logAppInfo("ops_access", { outcome: "view", path, sid: session.sid });
  return session;
}
