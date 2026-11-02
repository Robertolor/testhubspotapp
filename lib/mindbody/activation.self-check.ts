import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseActivationResponse } from "./activation";
import { sourceUsername } from "./config";
import {
  isActivationAccount,
  isMindbodyConnected,
  resolveMindbodyApiKey,
  resolveMindbodyLogin,
} from "./connection";
import type { MindbodyAccount } from "@/lib/db/types";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const base: MindbodyAccount = {
  id: "a1",
  tenant_id: "t1",
  site_id: 12345,
  api_key_encrypted: null,
  staff_username: null,
  staff_password_encrypted: null,
  access_token_encrypted: null,
  oauth_expires_at: null,
};

// Source username: Mindbody expects "_" + source name.
assert(sourceUsername("MethodData") === "_MethodData", "underscore added");
assert(sourceUsername("_MethodData") === "_MethodData", "underscore not doubled");

// Activation link parsing.
const okLink = parseActivationResponse(200, { ActivationCode: "ABC123", ActivationLink: "https://x/activate" });
assert(okLink.ok && okLink.activation.activationCode === "ABC123", "activation code parsed");
const notLive = parseActivationResponse(403, { Error: { Code: "DeniedAccess", Message: "Not approved" } });
assert(!notLive.ok && notLive.message.includes("Not approved"), "error surfaced with Mindbody's message");
assert(!parseActivationResponse(200, {}).ok, "missing fields is not a success");

// Connected rules.
const activation: MindbodyAccount = { ...base, connection_mode: "activation" };
assert(isActivationAccount(activation), "activation mode detected");
assert(!isMindbodyConnected(activation), "activation account not connected until approved");
assert(isMindbodyConnected({ ...activation, activated_at: "2026-10-16T10:00:00Z" }), "approved activation account is connected");
assert(!isMindbodyConnected({ ...base, connection_mode: undefined }), "legacy account without key/login is not connected");
assert(!isActivationAccount({ connection_mode: undefined }), "missing mode means legacy (before migration)");

// Activation accounts use MethodData's key and source login, never studio secrets.
process.env.MINDBODY_DEVELOPER_API_KEY = "dev-key";
process.env.MINDBODY_SOURCE_NAME = "MethodData";
process.env.MINDBODY_SOURCE_PASSWORD = "source-pass";
assert(resolveMindbodyApiKey(activation) === "dev-key", "activation uses the developer API key");
const login = resolveMindbodyLogin(activation);
assert(login.username === "_MethodData" && login.password === "source-pass", "activation uses source credentials");

let threw = false;
try {
  resolveMindbodyLogin({ ...base, connection_mode: "staff" });
} catch {
  threw = true;
}
assert(threw, "legacy account without a staff login fails clearly");

// The routes keep the studio name current: a new Site ID clears the previous
// site's name, and approval looks the new one up.
const routes = join(process.cwd(), "app/api/tenants/[tenantId]/mindbody/activation");
assert(readFileSync(join(routes, "route.ts"), "utf8").includes("site_name: null"), "a new Site ID clears the old name");
assert(readFileSync(join(routes, "check/route.ts"), "utf8").includes("getStudioNameForTerms("), "approval saves the name");

// Checkout waits for Mindbody, on the server and on the Billing page.
for (const file of ["app/api/billing/checkout/route.ts", "app/(dashboard)/billing/page.tsx"]) {
  const source = readFileSync(join(process.cwd(), file), "utf8");
  assert(source.includes("isTenantMindbodyConnected("), `${file} must require Mindbody before checkout`);
}

// Studio name for the Terms pop-up. Fake Supabase and Mindbody: every request
// goes through this fetch stub, so the check needs no network and no real keys.
async function studioNameChecks() {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://activation-check.supabase.test";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "activation-check-service-role";
  process.env.TOKEN_ENCRYPTION_KEY = "activation-check-key";

  let row: MindbodyAccount | null = null;
  let lookups: { apiKey: string | null; siteId: string | null }[] = [];
  let saves: { site_name?: string | null }[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    if (url.includes("/rest/v1/mindbody_accounts")) {
      if (method === "GET") return new Response(JSON.stringify(row ? [row] : []), { status: 200 });
      saves.push(JSON.parse(String(init?.body)));
      return new Response(null, { status: 204 });
    }
    if (url.includes("/rest/v1/mindbody_api_calls")) return new Response(null, { status: 201 });
    if (url.includes("/site/sites")) {
      const headers = new Headers(init?.headers);
      lookups.push({ apiKey: headers.get("Api-Key"), siteId: headers.get("SiteId") });
      return new Response(JSON.stringify({ Sites: [{ Id: 12345, Name: "  Sunrise   Yoga " }] }), { status: 200 });
    }
    throw new Error(`unexpected fetch ${method} ${url}`);
  }) as typeof fetch;

  const { encryptSecret } = await import("@/lib/crypto/secrets");
  const { decryptStoredText, encryptStoredText } = await import("@/lib/crypto/stored-text");
  const { getStudioNameForTerms } = await import("./site-name");
  // Each call gets its own result, so one case's asserts don't narrow the next.
  const nameFor = async (account: MindbodyAccount) => {
    row = account;
    lookups = [];
    saves = [];
    const name = await getStudioNameForTerms("t1");
    return { name, lookups, saves };
  };

  const approvedAt = "2026-11-02T10:00:00Z";
  const approved = await nameFor({ ...activation, activated_at: approvedAt });
  assert(approved.name === "Sunrise Yoga", "approved studio gets its name");
  assert(approved.lookups.length === 1 && approved.lookups[0].apiKey === "dev-key", "looked up with Method Data's key");
  assert(approved.lookups[0].siteId === "12345", "looked up for the studio's site");
  const savedName = approved.saves[0]?.site_name;
  assert(approved.saves.length === 1 && decryptStoredText(savedName) === "Sunrise Yoga", "name saved");
  assert(savedName !== "Sunrise Yoga", "name saved encrypted, not in plain text");

  const unapproved = await nameFor({ ...activation, activated_at: null });
  assert(unapproved.name === null, "no name before the owner approves");
  assert(unapproved.lookups.length === 0, "no Mindbody call before the owner approves");

  const reused = await nameFor({ ...activation, activated_at: approvedAt, site_name: encryptStoredText("Saved Studio") });
  assert(reused.name === "Saved Studio" && reused.lookups.length === 0, "saved name reused without a Mindbody call");

  const staff = await nameFor({ ...base, connection_mode: "staff", api_key_encrypted: encryptSecret("studio-key") });
  assert(staff.lookups.length === 1 && staff.lookups[0].apiKey === "studio-key", "staff-login studio still uses its own key");
}

studioNameChecks()
  .then(() => console.log("mindbody activation self-check passed"))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
