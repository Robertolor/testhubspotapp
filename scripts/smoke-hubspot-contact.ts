/**
 * Live check: refresh at HubSpot (Connect app credentials), read one contact,
 * PATCH it, confirm, restore. Prints ids/lengths only — never tokens.
 *
 * Env (Connect app, not a different HubSpot app):
 *   HUBSPOT_CLIENT_ID
 *   HUBSPOT_CLIENT_SECRET
 *   HUBSPOT_REFRESH_TOKEN
 */
import fs from "node:fs";
import path from "node:path";
import { getContact, updateContact } from "../lib/hubspot/crm";

const TOKEN = "https://api.hubapi.com/oauth/2026-03/token";
const CONTACTS = "https://api.hubapi.com/crm/v3/objects/contacts";
const MARKER = " [connect-flow-smoke]";

function loadEnvLocal() {
  const file = path.join(__dirname, "..", ".env.local");
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 1) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim();
    if (!process.env[key]) process.env[key] = value;
  }
}

async function refreshAccessToken(): Promise<{
  accessToken: string;
  expiresIn: number;
}> {
  const clientId = process.env.HUBSPOT_CLIENT_ID;
  const clientSecret = process.env.HUBSPOT_CLIENT_SECRET;
  const refreshToken = process.env.HUBSPOT_REFRESH_TOKEN;
  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error(
      "HUBSPOT_CLIENT_ID, HUBSPOT_CLIENT_SECRET, and HUBSPOT_REFRESH_TOKEN are required",
    );
  }
  const res = await fetch(TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
    }),
  });
  const json = (await res.json()) as {
    access_token?: string;
    expires_in?: number;
    error_description?: string;
    message?: string;
  };
  if (!res.ok || !json.access_token) {
    throw new Error(
      json.error_description || json.message || `HubSpot refresh failed (${res.status})`,
    );
  }
  return {
    accessToken: json.access_token,
    expiresIn: json.expires_in ?? 1800,
  };
}

async function firstContactId(accessToken: string): Promise<string> {
  const res = await fetch(`${CONTACTS}?limit=1&properties=jobtitle`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`HubSpot list contacts failed (${res.status})`);
  }
  const json = (await res.json()) as { results?: { id: string }[] };
  const id = json.results?.[0]?.id;
  if (!id) {
    throw new Error("portal has no contacts to update");
  }
  return id;
}

async function main() {
  loadEnvLocal();
  const { accessToken, expiresIn } = await refreshAccessToken();
  const contactId = await firstContactId(accessToken);
  const before = await getContact(accessToken, contactId, ["jobtitle"]);
  const original = before.jobtitle ?? "";
  const updated = original.includes(MARKER) ? original : `${original}${MARKER}`;

  await updateContact(accessToken, contactId, { jobtitle: updated });
  const mid = await getContact(accessToken, contactId, ["jobtitle"]);
  if (mid.jobtitle !== updated) {
    throw new Error("contact did not show the updated jobtitle");
  }

  await updateContact(accessToken, contactId, { jobtitle: original });
  const after = await getContact(accessToken, contactId, ["jobtitle"]);
  if ((after.jobtitle ?? "") !== original) {
    throw new Error("contact jobtitle was not restored");
  }

  console.log(
    JSON.stringify({
      ok: true,
      contactId,
      expiresIn,
      accessTokenChars: accessToken.length,
      updated: true,
      restored: true,
    }),
  );
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
