import { decryptSecret } from "@/lib/crypto/secrets";
import type { MindbodyAccount } from "@/lib/db/types";
import {
  getMindbodyDeveloperApiKey,
  getMindbodySourceCredentials,
} from "@/lib/mindbody/config";

/**
 * The only place that decides which Mindbody API key and login a tenant uses.
 * - activation: MethodData's developer API key + MethodData source credentials
 *   (the studio owner approved us in Mindbody; nothing secret is stored per studio).
 * - staff (legacy): the studio's pasted API key + staff username/password.
 */
export function isActivationAccount(account: Pick<MindbodyAccount, "connection_mode">): boolean {
  return account.connection_mode === "activation";
}

export function resolveMindbodyApiKey(account: MindbodyAccount): string {
  if (isActivationAccount(account)) return getMindbodyDeveloperApiKey();
  if (!account.api_key_encrypted) {
    throw new Error("Mindbody API key not configured for tenant");
  }
  return decryptSecret(account.api_key_encrypted);
}

export function resolveMindbodyLogin(account: MindbodyAccount): {
  username: string;
  password: string;
} {
  if (isActivationAccount(account)) return getMindbodySourceCredentials();
  if (!account.staff_username || !account.staff_password_encrypted) {
    throw new Error(
      "Mindbody staff credentials not configured. Add staff username and password in Settings."
    );
  }
  return {
    username: account.staff_username,
    password: decryptSecret(account.staff_password_encrypted),
  };
}

/** Ready to sync: activation accounts once approved; legacy accounts once key + login are saved. */
export function isMindbodyConnected(
  account: MindbodyAccount | null | undefined
): account is MindbodyAccount {
  if (!account?.site_id) return false;
  if (isActivationAccount(account)) return Boolean(account.activated_at);
  return Boolean(
    account.api_key_encrypted && account.staff_username && account.staff_password_encrypted
  );
}
