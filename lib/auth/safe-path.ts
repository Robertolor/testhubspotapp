/**
 * Same-origin relative paths only. Next.js redirect() accepts absolute URLs,
 * so untrusted query values must never pass through as-is.
 */
export function safeAppPath(
  value: string | null | undefined,
  fallback = "/setup"
): string {
  if (!value) return fallback;
  const path = value.trim();
  if (!path.startsWith("/")) return fallback;
  if (path.startsWith("//")) return fallback;
  if (path.includes("\\") || path.includes("://")) return fallback;
  return path;
}
