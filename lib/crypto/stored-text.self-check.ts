import {
  decryptStoredText,
  decryptSyncErrorRow,
  decryptSyncEventRow,
  encryptStoredText,
  isStoredCiphertext,
} from "./stored-text";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const savedKey = process.env.TOKEN_ENCRYPTION_KEY;
process.env.TOKEN_ENCRYPTION_KEY = "stored-text-self-check-key";

try {
  const original = "staff@studio.example";
  const stored = encryptStoredText(original);
  assert(stored !== original, "stored value must not be plaintext");
  assert(isStoredCiphertext(stored), "stored value must use enc:v1 prefix");
  assert(!stored!.includes(original), "ciphertext must not contain the email");
  assert(decryptStoredText(stored) === original, "decrypt must restore text");
  assert(decryptStoredText(original) === original, "legacy plaintext still reads");
  assert(encryptStoredText(stored) === stored, "encrypt is idempotent");
  assert(encryptStoredText("  ") === null, "blank text stores as null");
  assert(decryptStoredText(null) === null, "null stays null");

  const event = decryptSyncEventRow({
    message: stored,
    source_id: encryptStoredText("100014053"),
    target_id: encryptStoredText("hs-1"),
  });
  assert(event.message === original, "event message decrypts for reports");
  assert(event.source_id === "100014053", "event source_id decrypts");
  assert(event.target_id === "hs-1", "event target_id decrypts");

  const errorRow = decryptSyncErrorRow({
    message: encryptStoredText("HubSpot event failed"),
    external_id: encryptStoredText("42"),
  });
  assert(errorRow.message === "HubSpot event failed", "error message decrypts");
  assert(errorRow.external_id === "42", "error external_id decrypts");
} finally {
  if (savedKey === undefined) delete process.env.TOKEN_ENCRYPTION_KEY;
  else process.env.TOKEN_ENCRYPTION_KEY = savedKey;
}

console.log("stored-text self-check passed");
