/**
 * The internal /ops area (Method Data staff only). Off unless
 * OPS_DASHBOARD_ENABLED=true. Kept free of Node-only imports so proxy.ts can
 * use it.
 */
export function isOpsDashboardEnabled(): boolean {
  return process.env.OPS_DASHBOARD_ENABLED === "true";
}

/** __Host- needs HTTPS, so local dev (http://localhost) uses a plain name. */
export function opsCookieName(): string {
  return process.env.NODE_ENV === "production" ? "__Host-mbs_ops" : "mbs_ops";
}

export const OPS_SESSION_MAX_AGE_SEC = 8 * 60 * 60;

/** Login attempts per IP before a lockout, and the lockout window. */
export const OPS_LOGIN_LIMIT = { limit: 5, windowMs: 15 * 60 * 1000 } as const;
