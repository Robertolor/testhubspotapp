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
  // Browsers drop tabs/newlines while parsing a Location URL, so "/\t/evil.example"
  // would become "//evil.example". Refuse any control character or inner space.
  if (/[\u0000- \u007f]/.test(path)) return fallback;
  if (!path.startsWith("/")) return fallback;
  if (path.startsWith("//")) return fallback;
  if (path.includes("\\") || path.includes("://")) return fallback;
  return path;
}
