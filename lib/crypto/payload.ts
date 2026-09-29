import { decryptSecret, encryptSecret } from "@/lib/crypto/secrets";

const ENC_FIELD = "__enc";
const REDACTED_FIELD = "_redacted";

export const REDACTED_WEBHOOK_PAYLOAD: Record<string, unknown> = {
  [REDACTED_FIELD]: true,
};

export function isRedactedWebhookPayload(stored: unknown): boolean {
  if (!stored || typeof stored !== "object" || Array.isArray(stored)) {
    return false;
  }
  return (stored as Record<string, unknown>)[REDACTED_FIELD] === true;
}

export function encryptWebhookPayload(
  payload: unknown
): Record<string, unknown> {
  return { [ENC_FIELD]: encryptSecret(JSON.stringify(payload ?? null)) };
}

export function decryptWebhookPayload(stored: unknown): unknown {
  if (isRedactedWebhookPayload(stored)) {
    throw new Error("Delivery payload was removed after processing");
  }
  if (!stored || typeof stored !== "object" || Array.isArray(stored)) {
    return stored;
  }
  const enc = (stored as Record<string, unknown>)[ENC_FIELD];
  if (typeof enc === "string") {
    return JSON.parse(decryptSecret(enc)) as unknown;
  }
  // Legacy plaintext rows written before encryption.
  return stored;
}
