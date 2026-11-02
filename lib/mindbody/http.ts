import { MINDBODY_PUBLIC_API, MINDBODY_WEBHOOKS_API } from "@/lib/mindbody/config";
import {
  mindbodyCallPurpose,
  mindbodyKeyOwner,
  normalizeMindbodyEndpoint,
  type MindbodyApi,
  type MindbodyCallRow,
} from "@/lib/mindbody/usage";
import { currentMindbodyUsage } from "@/lib/mindbody/usage-context";
import {
  flushMindbodyUsage,
  MINDBODY_USAGE_BATCH_SIZE,
} from "@/lib/mindbody/usage-recorder";

export interface MindbodyFetchRequest {
  api: MindbodyApi;
  method: string;
  /** Path under the API base, e.g. "/client/clients". */
  path: string;
  query?: Record<string, string>;
  apiKey: string;
  /** Public API calls send it as the SiteId header. */
  siteId?: number | null;
  accessToken?: string;
  body?: unknown;
  /** Overrides the tenant from the usage context (e.g. the account's own). */
  tenantId?: string | null;
}

const BASE_URL: Record<MindbodyApi, string> = {
  public: MINDBODY_PUBLIC_API,
  push: MINDBODY_WEBHOOKS_API,
};

/**
 * The only place the app calls Mindbody. Every call is recorded in
 * mindbody_api_calls with the reason from withMindbodyUsage (or "unknown").
 * lib/mindbody/usage.self-check.ts fails if a Mindbody fetch goes around it.
 */
export async function mindbodyFetch(request: MindbodyFetchRequest): Promise<Response> {
  const url = new URL(`${BASE_URL[request.api]}${request.path}`);
  for (const [key, value] of Object.entries(request.query ?? {})) {
    url.searchParams.set(key, value);
  }

  const headers: Record<string, string> = {
    "Api-Key": request.apiKey,
    "Content-Type": "application/json",
  };
  if (request.siteId != null) headers.SiteId = String(request.siteId);
  if (request.accessToken) headers.Authorization = `Bearer ${request.accessToken}`;

  const startedAt = Date.now();
  let status = 0;
  try {
    const res = await fetch(url.toString(), {
      method: request.method,
      headers,
      body: request.body === undefined ? undefined : JSON.stringify(request.body),
      signal: AbortSignal.timeout(30_000),
    });
    status = res.status;
    return res;
  } finally {
    await recordMindbodyCall(request, status, Date.now() - startedAt, startedAt);
  }
}

async function recordMindbodyCall(
  request: MindbodyFetchRequest,
  status: number,
  durationMs: number,
  startedAt: number
): Promise<void> {
  const context = currentMindbodyUsage();
  const row: MindbodyCallRow = {
    called_at: new Date(startedAt).toISOString(),
    tenant_id: request.tenantId ?? context?.tenantId ?? null,
    site_id: request.siteId ?? null,
    api: request.api,
    method: request.method.toUpperCase(),
    endpoint: normalizeMindbodyEndpoint(request.path),
    status,
    duration_ms: durationMs,
    trigger: context?.trigger ?? "unknown",
    purpose: mindbodyCallPurpose(request.api, request.method, request.path, request.query),
    key_owner: mindbodyKeyOwner(request.apiKey),
    sync_run_id: context?.syncRunId ?? null,
    delivery_id: context?.deliveryId ?? null,
  };

  if (!context || context.closed) {
    // Outside withMindbodyUsage, or finishing after it (e.g. a timed-out
    // lookup): write it now so it isn't lost.
    await flushMindbodyUsage([row]);
    return;
  }
  context.buffer.push(row);
  if (context.buffer.length >= MINDBODY_USAGE_BATCH_SIZE) {
    await flushMindbodyUsage(context.buffer);
  }
}
