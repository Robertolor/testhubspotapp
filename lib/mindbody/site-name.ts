import { decryptStoredText, encryptStoredText } from "@/lib/crypto/stored-text";
import { getSupabase } from "@/lib/db/client";
import type { MindbodyAccount } from "@/lib/db/types";
import { errorMessage, logAppWarn } from "@/lib/log/safe";
import { isActivationAccount, resolveMindbodyApiKey } from "@/lib/mindbody/connection";
import { withMindbodyUsage } from "@/lib/mindbody/usage-context";
import { fetchMindbodySiteName } from "./client";

const LOOKUP_TIMEOUT_MS = 5_000;
const MAX_NAME_LENGTH = 200;

export function cleanSiteName(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.replace(/\s+/g, " ").trim();
  return name ? name.slice(0, MAX_NAME_LENGTH) : null;
}

/**
 * Best effort: a missing name only means the pop-up uses its fallback wording.
 * Saving null clears the name of a previous site, so it is looked up again.
 */
export async function saveMindbodySiteName(
  tenantId: string,
  name: string | null | undefined
): Promise<void> {
  const { error } = await getSupabase()
    .from("mindbody_accounts")
    .update({ site_name: encryptStoredText(cleanSiteName(name)) })
    .eq("tenant_id", tenantId);
  if (error) {
    logAppWarn("studio_name", {
      tenantId,
      outcome: "save_failed",
      message: error.message,
    });
  }
}

async function lookUpSiteName(
  tenantId: string,
  siteId: number,
  apiKey: string
): Promise<string | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), LOOKUP_TIMEOUT_MS);
  });
  try {
    return await Promise.race([
      withMindbodyUsage({ trigger: "studio_name", tenantId }, () =>
        fetchMindbodySiteName(siteId, apiKey)
      ),
      timeout,
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The studio name for the Terms pop-up ("on behalf of [studio name]"): the
 * Mindbody site name saved when the studio connected Mindbody. Studios that
 * connected before names were saved get it looked up once, then saved. null
 * when Mindbody isn't connected or the name can't be found; the pop-up then
 * uses STUDIO_NAME_FALLBACK. The activation check calls it right after the
 * owner approves us, so activation studios have their name from the start.
 */
export async function getStudioNameForTerms(
  tenantId: string
): Promise<string | null> {
  const { data, error } = await getSupabase()
    .from("mindbody_accounts")
    // "*" so this keeps working before the site-activation migration is applied.
    .select("*")
    .eq("tenant_id", tenantId)
    .maybeSingle();
  if (error) {
    logAppWarn("studio_name", {
      tenantId,
      outcome: "read_failed",
      message: error.message,
    });
    return null;
  }
  if (!data) return null;
  const account = data as MindbodyAccount;

  const saved = cleanSiteName(decryptStoredText(account.site_name));
  if (saved) return saved;
  // Activation studios are looked up with Method Data's key once the owner has
  // approved us; staff-login studios with their own key.
  if (isActivationAccount(account) ? !account.activated_at : !account.api_key_encrypted) {
    return null;
  }

  try {
    const name = cleanSiteName(
      await lookUpSiteName(tenantId, account.site_id, resolveMindbodyApiKey(account))
    );
    if (name) await saveMindbodySiteName(tenantId, name);
    return name;
  } catch (error) {
    logAppWarn("studio_name", {
      tenantId,
      outcome: "lookup_failed",
      message: errorMessage(error),
    });
    return null;
  }
}
