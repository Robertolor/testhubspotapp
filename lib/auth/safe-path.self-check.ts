import { safeAppPath } from "./safe-path";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

assert(safeAppPath("/setup") === "/setup", "relative app path must pass");
assert(safeAppPath("/settings/mappings") === "/settings/mappings", "nested path must pass");
assert(safeAppPath(undefined) === "/setup", "missing value uses fallback");
assert(safeAppPath("") === "/setup", "empty value uses fallback");
assert(
  safeAppPath("https://evil.example/phish") === "/setup",
  "absolute https URL must not pass"
);
assert(safeAppPath("//evil.example") === "/setup", "protocol-relative URL must not pass");
assert(
  safeAppPath("/\\evil.example") === "/setup",
  "backslash-escaped host must not pass"
);
assert(safeAppPath("/\t/evil.example") === "/setup", "embedded tab must not pass");
assert(safeAppPath("/\n/evil.example") === "/setup", "embedded newline must not pass");
assert(safeAppPath("/\r/evil.example") === "/setup", "embedded carriage return must not pass");
assert(safeAppPath("/ /evil.example") === "/setup", "embedded space must not pass");
assert(safeAppPath("  /setup  ") === "/setup", "surrounding whitespace is still trimmed");
assert(safeAppPath("/reports?run=1") === "/reports?run=1", "query string must pass");
assert(
  safeAppPath("https://evil.example", "/billing") === "/billing",
  "custom fallback must apply"
);

console.log("safe-path self-check passed");
