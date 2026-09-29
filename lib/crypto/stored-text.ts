import { decryptSecret, encryptSecret } from "@/lib/crypto/secrets";

const PREFIX = "enc:v1:";

export function isStoredCiphertext(value: string | null | undefined): boolean {
  return typeof value === "string" && value.startsWith(PREFIX);
}

export function encryptStoredText(
  value: string | null | undefined
): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (isStoredCiphertext(trimmed)) return trimmed;
  return `${PREFIX}${encryptSecret(trimmed)}`;
}

export function decryptStoredText(
  value: string | null | undefined
): string | null {
  if (value == null) return null;
  if (!isStoredCiphertext(value)) return value;
  return decryptSecret(value.slice(PREFIX.length));
}

export function decryptSyncEventRow<
  T extends {
    message?: string | null;
    source_id?: string | null;
    target_id?: string | null;
  },
>(row: T): T {
  return {
    ...row,
    message:
      row.message === undefined ? row.message : decryptStoredText(row.message),
    source_id:
      row.source_id === undefined
        ? row.source_id
        : decryptStoredText(row.source_id),
    target_id:
      row.target_id === undefined
        ? row.target_id
        : decryptStoredText(row.target_id),
  };
}

export function decryptSyncErrorRow<
  T extends {
    message?: string | null;
    external_id?: string | null;
  },
>(row: T): T {
  return {
    ...row,
    message:
      row.message === undefined ? row.message : decryptStoredText(row.message),
    external_id:
      row.external_id === undefined
        ? row.external_id
        : decryptStoredText(row.external_id),
  };
}
