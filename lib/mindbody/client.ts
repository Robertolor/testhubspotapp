import { decryptSecret } from "@/lib/crypto/secrets";
import { decryptStoredText } from "@/lib/crypto/stored-text";
import { getSupabase } from "@/lib/db/client";
import type { MindbodyAccount } from "@/lib/db/types";
import type { MindbodyClientWritePayload } from "@/lib/mapping/transform";
import { MINDBODY_PUBLIC_API } from "@/lib/mindbody/config";
import { getValidMindbodyUserToken } from "@/lib/mindbody/tokens";

export interface MindbodyClientRecord {
  Id: string;
  UniqueId: number;
  FirstName?: string;
  LastName?: string;
  Email?: string;
  MobilePhone?: string;
  HomePhone?: string;
  LastModifiedDateTime?: string;
  CreationDate?: string;
}

export async function getMindbodyAccountByTenant(
  tenantId: string
): Promise<MindbodyAccount | null> {
  const { data, error } = await getSupabase()
    .from("mindbody_accounts")
    .select("*")
    .eq("tenant_id", tenantId)
    .maybeSingle();
  if (error) throw error;
  return data ? decodeMindbodyAccount(data as MindbodyAccount) : null;
}

export async function getMindbodyAccountsBySite(
  siteId: number
): Promise<MindbodyAccount[]> {
  const { data, error } = await getSupabase()
    .from("mindbody_accounts")
    .select("*")
    .eq("site_id", siteId);
  if (error) throw error;
  return ((data ?? []) as MindbodyAccount[]).map(decodeMindbodyAccount);
}

function decodeMindbodyAccount(account: MindbodyAccount): MindbodyAccount {
  return {
    ...account,
    staff_username: decryptStoredText(account.staff_username),
  };
}

function getApiKey(account: MindbodyAccount): string {
  if (!account.api_key_encrypted) {
    throw new Error("Mindbody API key not configured for tenant");
  }
  return decryptSecret(account.api_key_encrypted);
}

/** The site's name from a GET /site/sites response, shown as the studio name. */
export function siteNameFromSitesResponse(
  body: unknown,
  siteId: number
): string | null {
  const sites = (body as { Sites?: { Id?: number; Name?: string }[] } | null)
    ?.Sites;
  if (!Array.isArray(sites)) return null;
  const site = sites.find((candidate) => candidate.Id === siteId) ?? sites[0];
  const name = typeof site?.Name === "string" ? site.Name.trim() : "";
  return name || null;
}

export async function testMindbodyConnection(
  siteId: number,
  apiKey: string
): Promise<{ ok: boolean; message: string; siteName?: string | null }> {
  try {
    const res = await mindbodyRequest(siteId, apiKey, "GET", "/site/sites", {
      Limit: "1",
    });
    if (!res.ok) {
      return { ok: false, message: await res.text() };
    }
    const siteName = siteNameFromSitesResponse(
      await res.json().catch(() => null),
      siteId
    );
    return { ok: true, message: "Connection successful", siteName };
  } catch (e) {
    return {
      ok: false,
      message: e instanceof Error ? e.message : "Connection failed",
    };
  }
}

export async function fetchMindbodySiteName(
  siteId: number,
  apiKey: string
): Promise<string | null> {
  const res = await mindbodyRequest(siteId, apiKey, "GET", "/site/sites", {
    SiteIds: String(siteId),
  });
  if (!res.ok) return null;
  return siteNameFromSitesResponse(await res.json().catch(() => null), siteId);
}

export async function mindbodyRequest(
  siteId: number,
  apiKey: string,
  method: string,
  path: string,
  query?: Record<string, string>,
  body?: unknown,
  accessToken?: string
): Promise<Response> {
  const url = new URL(`${MINDBODY_PUBLIC_API}${path}`);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      url.searchParams.set(k, v);
    }
  }

  const headers: Record<string, string> = {
    "Api-Key": apiKey,
    SiteId: String(siteId),
    "Content-Type": "application/json",
  };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  return fetch(url.toString(), {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
}

async function mindbodyRequestForAccount(
  account: MindbodyAccount,
  method: string,
  path: string,
  query?: Record<string, string>,
  body?: unknown,
  options?: { requireUserToken?: boolean }
): Promise<Response> {
  const apiKey = getApiKey(account);
  const requireUserToken = options?.requireUserToken ?? true;
  const accessToken = requireUserToken
    ? await getValidMindbodyUserToken(account)
    : undefined;

  return mindbodyRequest(
    account.site_id,
    apiKey,
    method,
    path,
    query,
    body,
    accessToken
  );
}

export async function fetchMindbodyClient(
  account: MindbodyAccount,
  clientId: string
): Promise<MindbodyClientRecord | null> {
  const res = await mindbodyRequestForAccount(
    account,
    "GET",
    "/client/clients",
    { ClientIds: clientId }
  );
  if (!res.ok) return null;
  const data = (await res.json()) as { Clients?: MindbodyClientRecord[] };
  return data.Clients?.[0] ?? null;
}

export async function listMindbodyClients(
  account: MindbodyAccount,
  offset: number,
  limit: number
): Promise<MindbodyClientRecord[]> {
  const res = await mindbodyRequestForAccount(
    account,
    "GET",
    "/client/clients",
    {
      Limit: String(limit),
      Offset: String(offset),
    }
  );
  if (!res.ok) {
    throw new Error(`Mindbody list clients failed: ${await res.text()}`);
  }
  const data = (await res.json()) as {
    Clients?: MindbodyClientRecord[];
    PaginationResponse?: { TotalResults: number };
  };
  return data.Clients ?? [];
}

export async function addOrUpdateMindbodyClient(
  account: MindbodyAccount,
  client: MindbodyClientWritePayload
): Promise<string> {
  const firstName = String(client.FirstName ?? "").trim() || "HubSpot";
  const lastName = String(client.LastName ?? "").trim() || "Contact";
  const body: Record<string, unknown> = {
    ...client,
    FirstName: firstName,
    LastName: lastName,
    Email: client.Email,
  };
  if (!client.Id) delete body.Id;
  if (
    !Array.isArray(client.CustomClientFields) ||
    client.CustomClientFields.length === 0
  ) {
    delete body.CustomClientFields;
  }

  if (client.Id) {
    const updateRes = await mindbodyRequestForAccount(
      account,
      "POST",
      "/client/updateclient",
      undefined,
      {
        Client: body,
        CrossRegionalUpdate: false,
      }
    );
    if (updateRes.ok) {
      const updated = (await updateRes.json()) as { Client?: { Id: string } };
      return updated.Client?.Id ?? client.Id;
    }
  }

  const createBody = { ...body };
  delete createBody.Id;
  const res = await mindbodyRequestForAccount(
    account,
    "POST",
    "/client/addclient",
    undefined,
    createBody
  );
  if (!res.ok) {
    throw new Error(`Mindbody add/update client failed: ${await res.text()}`);
  }
  const data = (await res.json()) as { Client?: { Id: string } };
  return data.Client?.Id ?? client.Id ?? "";
}

export interface MindbodyCustomClientFieldDefinition {
  Id: number;
  Name: string;
  DataType?: string;
}

export async function listMindbodyCustomClientFieldDefinitions(
  account: MindbodyAccount
): Promise<MindbodyCustomClientFieldDefinition[]> {
  const res = await mindbodyRequestForAccount(
    account,
    "GET",
    "/client/customclientfields"
  );
  if (!res.ok) {
    throw new Error(
      `Mindbody custom client fields failed: ${await res.text()}`
    );
  }
  const data = (await res.json()) as {
    CustomClientFields?: MindbodyCustomClientFieldDefinition[];
  };
  return data.CustomClientFields ?? [];
}

export async function fetchClientContracts(
  account: MindbodyAccount,
  clientId: string
): Promise<Record<string, unknown>[]> {
  const res = await mindbodyRequestForAccount(
    account,
    "GET",
    "/client/clientcontracts",
    { ClientId: clientId }
  );
  if (!res.ok) return [];
  const data = (await res.json()) as { Contracts?: Record<string, unknown>[] };
  return data.Contracts ?? [];
}

export async function listMindbodySales(
  account: MindbodyAccount,
  offset: number,
  limit: number,
  options?: { startSaleDateTime?: string }
): Promise<Record<string, unknown>[]> {
  const query: Record<string, string> = {
    Limit: String(limit),
    Offset: String(offset),
  };
  if (options?.startSaleDateTime) {
    query.StartSaleDateTime = options.startSaleDateTime;
  }
  const res = await mindbodyRequestForAccount(
    account,
    "GET",
    "/sale/sales",
    query
  );
  if (!res.ok) {
    throw new Error(`Mindbody list sales failed: ${await res.text()}`);
  }
  const data = (await res.json()) as {
    Sales?: Record<string, unknown>[];
    PaginationResponse?: { TotalResults: number };
  };
  return data.Sales ?? [];
}

export interface ListStaffAppointmentsOptions {
  startDate: string;
  endDate: string;
  offset?: number;
  limit?: number;
}

/** Pull staff appointments for a date window (Mindbody Public API v6). */
export async function listMindbodyStaffAppointments(
  account: MindbodyAccount,
  options: ListStaffAppointmentsOptions
): Promise<Record<string, unknown>[]> {
  const limit = options.limit ?? 100;
  const offset = options.offset ?? 0;
  const res = await mindbodyRequestForAccount(
    account,
    "GET",
    "/appointment/staffappointments",
    {
      "request.startDate": options.startDate,
      "request.endDate": options.endDate,
      "request.limit": String(limit),
      "request.offset": String(offset),
    }
  );
  if (!res.ok) {
    throw new Error(
      `Mindbody list staff appointments failed: ${await res.text()}`
    );
  }
  const data = (await res.json()) as {
    Appointments?: Record<string, unknown>[];
    StaffAppointments?: Record<string, unknown>[];
  };
  return data.Appointments ?? data.StaffAppointments ?? [];
}

export interface ListClientVisitsOptions {
  clientId: string;
  startDate: string;
  endDate: string;
  offset?: number;
  limit?: number;
}

/** Pull visits for one client in a date window (Mindbody Public API v6). */
export async function listMindbodyClientVisits(
  account: MindbodyAccount,
  options: ListClientVisitsOptions
): Promise<Record<string, unknown>[]> {
  const limit = options.limit ?? 100;
  const offset = options.offset ?? 0;
  const res = await mindbodyRequestForAccount(
    account,
    "GET",
    "/client/clientvisits",
    {
      "request.clientId": options.clientId,
      "request.startDate": options.startDate,
      "request.endDate": options.endDate,
      "request.limit": String(limit),
      "request.offset": String(offset),
    }
  );
  if (!res.ok) {
    throw new Error(
      `Mindbody list client visits failed: ${await res.text()}`
    );
  }
  const data = (await res.json()) as {
    Visits?: Record<string, unknown>[];
    ClientVisits?: Record<string, unknown>[];
  };
  return data.Visits ?? data.ClientVisits ?? [];
}

export interface ListClientPurchasesOptions {
  clientId: string;
  startDate: string;
  endDate: string;
  offset?: number;
  limit?: number;
}

/** Pull purchases for one client in a date window (includes PurchasedItems on Sale). */
export async function listMindbodyClientPurchases(
  account: MindbodyAccount,
  options: ListClientPurchasesOptions
): Promise<Record<string, unknown>[]> {
  const limit = options.limit ?? 100;
  const offset = options.offset ?? 0;
  const res = await mindbodyRequestForAccount(
    account,
    "GET",
    "/client/clientpurchases",
    {
      "request.clientId": options.clientId,
      "request.startDate": options.startDate,
      "request.endDate": options.endDate,
      "request.limit": String(limit),
      "request.offset": String(offset),
    }
  );
  if (!res.ok) {
    throw new Error(
      `Mindbody list client purchases failed: ${await res.text()}`
    );
  }
  const data = (await res.json()) as {
    Purchases?: Record<string, unknown>[];
    ClientPurchases?: Record<string, unknown>[];
  };
  return data.Purchases ?? data.ClientPurchases ?? [];
}
