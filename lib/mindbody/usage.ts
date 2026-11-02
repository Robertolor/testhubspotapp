import type { MindbodyUsageTrigger } from "@/lib/mindbody/usage-context";

/**
 * One Mindbody API call, as stored in mindbody_api_calls. Paths only: query
 * strings and bodies carry client IDs and personal data, so they are never kept.
 */
export interface MindbodyCallRow {
  called_at: string;
  tenant_id: string | null;
  site_id: number | null;
  api: MindbodyApi;
  method: string;
  endpoint: string;
  status: number;
  duration_ms: number;
  trigger: MindbodyUsageTrigger;
  purpose: MindbodyCallPurpose;
  key_owner: MindbodyKeyOwner;
  sync_run_id: string | null;
  delivery_id: string | null;
}

/** public = Public API v6; push = Push (webhook subscription) API. */
export type MindbodyApi = "public" | "push";

/** Whose Mindbody developer account pays: Method Data's key or the studio's own. */
export type MindbodyKeyOwner = "methoddata" | "studio";

export const MINDBODY_CALL_PURPOSES = [
  "token",
  "read_client",
  "list_clients",
  "write_client",
  "custom_fields",
  "contracts",
  "visits",
  "purchases",
  "sales",
  "appointments",
  "site_info",
  "activation_code",
  "push_subscription",
  "other",
] as const;

export type MindbodyCallPurpose = (typeof MINDBODY_CALL_PURPOSES)[number];

const ID_SEGMENT = /^(\d+|[0-9a-f]{8}-[0-9a-f-]{27,}|[0-9a-f]{24,})$/i;

/**
 * "/subscriptions/3f2a…?x=1" → "/subscriptions/:id". Lowercase, no query
 * string, and only characters the table's CHECK allows, so one odd path can't
 * make a whole batch fail to insert.
 */
export function normalizeMindbodyEndpoint(path: string): string {
  const withoutQuery = path.split("?")[0] ?? "";
  const segments = withoutQuery
    .split("/")
    .filter(Boolean)
    .map((segment) =>
      ID_SEGMENT.test(segment)
        ? ":id"
        : segment.toLowerCase().replace(/[^a-z0-9_-]/g, "_")
    );
  return `/${segments.join("/")}`.slice(0, 200);
}

const PUBLIC_PURPOSES: Record<string, MindbodyCallPurpose> = {
  "POST /usertoken/issue": "token",
  "POST /client/updateclient": "write_client",
  "POST /client/addclient": "write_client",
  "GET /client/customclientfields": "custom_fields",
  "GET /client/clientcontracts": "contracts",
  "GET /client/clientvisits": "visits",
  "GET /client/clientpurchases": "purchases",
  "GET /sale/sales": "sales",
  "GET /appointment/staffappointments": "appointments",
  "GET /site/sites": "site_info",
  "GET /site/activationcode": "activation_code",
};

/** What a call does, from its API, method, path and query. */
export function mindbodyCallPurpose(
  api: MindbodyApi,
  method: string,
  path: string,
  query?: Record<string, string>
): MindbodyCallPurpose {
  if (api === "push") return "push_subscription";
  const endpoint = normalizeMindbodyEndpoint(path);
  const verb = method.toUpperCase();
  if (verb === "GET" && endpoint === "/client/clients") {
    return query?.ClientIds ? "read_client" : "list_clients";
  }
  return PUBLIC_PURPOSES[`${verb} ${endpoint}`] ?? "other";
}

/** Method Data pays when the call uses MINDBODY_DEVELOPER_API_KEY. */
export function mindbodyKeyOwner(
  apiKey: string,
  developerApiKey: string | undefined = process.env.MINDBODY_DEVELOPER_API_KEY
): MindbodyKeyOwner {
  return developerApiKey && apiKey === developerApiKey ? "methoddata" : "studio";
}
