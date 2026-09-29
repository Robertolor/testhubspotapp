import { decryptWebhookPayload, encryptWebhookPayload, isRedactedWebhookPayload } from "./payload";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const savedKey = process.env.TOKEN_ENCRYPTION_KEY;
process.env.TOKEN_ENCRYPTION_KEY = "payload-self-check-key";

try {
  const original = {
    eventId: "client.updated",
    eventData: { email: "studio-client@example.com", firstName: "Ada" },
  };
  const stored = encryptWebhookPayload(original);
  assert(typeof stored.__enc === "string", "stored envelope must be ciphertext");
  assert(
    !JSON.stringify(stored).includes("studio-client@example.com"),
    "ciphertext must not contain the email"
  );
  const roundTrip = decryptWebhookPayload(stored) as typeof original;
  assert(roundTrip.eventData.email === original.eventData.email, "decrypt must restore JSON");

  assert(isRedactedWebhookPayload({ _redacted: true }), "redacted marker must be detected");
  assert(!isRedactedWebhookPayload(stored), "ciphertext is not redacted");
  assert(!isRedactedWebhookPayload(original), "legacy plaintext is not redacted");

  const legacy = decryptWebhookPayload(original) as typeof original;
  assert(legacy.eventId === "client.updated", "legacy plaintext rows must still read");

  try {
    decryptWebhookPayload({ _redacted: true });
    throw new Error("redacted decrypt must throw");
  } catch (error) {
    assert(
      error instanceof Error && error.message.includes("removed after processing"),
      "redacted payload must refuse decrypt"
    );
  }
} finally {
  if (savedKey === undefined) delete process.env.TOKEN_ENCRYPTION_KEY;
  else process.env.TOKEN_ENCRYPTION_KEY = savedKey;
}

console.log("payload encryption self-check passed");
