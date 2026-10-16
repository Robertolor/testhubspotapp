export const MINDBODY_PUBLIC_API = "https://api.mindbodyonline.com/public/v6";
export const MINDBODY_WEBHOOKS_API =
  "https://mb-api.mindbodyonline.com/push/api/v1";

export const MINDBODY_WEBHOOK_EVENTS = [
  "client.created",
  "client.updated",
  "clientContract.created",
  "clientContract.updated",
  "clientSale.created",
] as const;

/**
 * MethodData's Mindbody source credentials (Developer Portal). After a studio
 * owner activates MethodData for their site, Mindbody accepts "_" + source name
 * with the source password at usertoken/issue, giving staff-level access
 * without the studio sharing any login.
 */
export function getMindbodySourceCredentials(): { username: string; password: string } {
  const name = process.env.MINDBODY_SOURCE_NAME?.trim();
  const password = process.env.MINDBODY_SOURCE_PASSWORD?.trim();
  if (!name || !password) {
    throw new Error("MINDBODY_SOURCE_NAME and MINDBODY_SOURCE_PASSWORD are not configured");
  }
  return { username: sourceUsername(name), password };
}

export function sourceUsername(sourceName: string): string {
  const trimmed = sourceName.trim();
  return trimmed.startsWith("_") ? trimmed : `_${trimmed}`;
}

export function getMindbodyDeveloperApiKey(): string {
  const key = process.env.MINDBODY_DEVELOPER_API_KEY;
  if (!key) {
    throw new Error("MINDBODY_DEVELOPER_API_KEY is not configured");
  }
  return key;
}
