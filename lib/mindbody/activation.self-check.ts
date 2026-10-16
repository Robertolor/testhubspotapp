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

console.log("mindbody activation self-check passed");
