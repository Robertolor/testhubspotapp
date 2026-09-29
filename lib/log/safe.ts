type LogFields = Record<string, string | number | boolean | null | undefined>;

function line(
  level: "info" | "warn" | "error",
  scope: string,
  fields: LogFields = {}
): string {
  const safe: Record<string, string | number | boolean | null> = {
    level,
    scope,
  };
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) continue;
    safe[key] = value;
  }
  return JSON.stringify(safe);
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "unknown error";
}

/** Operational logs only. Never pass payloads, emails, names, or tokens. */
export function logAppInfo(scope: string, fields?: LogFields): void {
  console.log(line("info", scope, fields));
}

export function logAppWarn(scope: string, fields?: LogFields): void {
  console.warn(line("warn", scope, fields));
}

export function logAppError(scope: string, error: unknown, fields?: LogFields): void {
  console.error(
    line("error", scope, { ...fields, message: errorMessage(error) })
  );
}
