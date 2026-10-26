import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { formatCount } from "@/components/ops/usage-chart";
import type { UsageFlagRow } from "@/lib/ops/usage-data";

export function StatTile({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-md border border-brand-border bg-white p-4">
      <p className="text-xs font-medium text-brand-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-brand-ink">{value}</p>
      {hint ? <p className="mt-1 text-xs text-brand-muted">{hint}</p> : null}
    </div>
  );
}

export function formatUsd(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
  }).format(value);
}

/** Per-call prices are fractions of a cent ($0.002). */
export function formatUsdPerCall(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 4,
  }).format(value);
}

export function monthLabel(month: string): string {
  return new Date(`${month}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Query string for /ops links: the month, plus demo=1 while in demo mode. */
export function opsQuery(options: { month?: string; demo?: boolean }): string {
  const params = new URLSearchParams();
  if (options.month) params.set("month", options.month.slice(0, 7));
  if (options.demo) params.set("demo", "1");
  const query = params.toString();
  return query ? `?${query}` : "";
}

export function DemoBanner({ exitHref }: { exitHref: string }) {
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
    >
      <p>
        <span className="font-semibold">Demo data.</span> Made-up studios and calls to show how the
        dashboard behaves. Nothing here is real or stored.
      </p>
      <Link href={exitHref} className="font-semibold text-amber-950 underline">
        Show real data
      </Link>
    </div>
  );
}

export function MonthPicker({
  months,
  selected,
  basePath,
  demo = false,
}: {
  months: string[];
  selected: string;
  basePath: string;
  demo?: boolean;
}) {
  if (months.length === 0) return null;
  return (
    <nav aria-label="Month" className="flex flex-wrap gap-2">
      {months.map((month) => (
        <Link
          key={month}
          href={`${basePath}${opsQuery({ month, demo })}`}
          aria-current={month === selected ? "page" : undefined}
          className={
            month === selected
              ? "rounded-md bg-brand-accent px-3 py-1 text-xs font-semibold text-white"
              : "rounded-md border border-brand-border bg-white px-3 py-1 text-xs font-medium text-brand-ink hover:bg-brand-paper"
          }
        >
          {monthLabel(month)}
        </Link>
      ))}
    </nav>
  );
}

const FLAG_LABELS: [keyof UsageFlagRow, string][] = [
  ["over_daily_budget", "Over 2,000 calls"],
  ["repeated_full_syncs", "Repeated full syncs"],
  ["repeated_test_syncs", "Repeated test syncs"],
  ["token_storm", "Token storm"],
  ["throttled", "Throttled (429)"],
  ["high_error_rate", "High error rate"],
  ["untagged", "Untagged calls"],
];

export function flagLabels(flag: UsageFlagRow): string[] {
  return FLAG_LABELS.filter(([key]) => flag[key] === true).map(([, label]) => label);
}

export function FlagList({
  flags,
  studioName,
  demo = false,
}: {
  flags: UsageFlagRow[];
  studioName: (tenantId: string | null) => string;
  demo?: boolean;
}) {
  if (flags.length === 0) {
    return <p className="text-sm text-brand-muted">Nothing flagged.</p>;
  }
  return (
    <ul className="divide-y divide-brand-border">
      {flags.map((flag) => (
        <li
          key={`${flag.day}-${flag.tenant_id}`}
          className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden />
          <span className="tabular-nums text-brand-muted">{flag.day}</span>
          {flag.tenant_id ? (
            <Link href={`/ops/studios/${flag.tenant_id}${opsQuery({ demo })}`} className="font-medium text-brand-link hover:underline">
              {studioName(flag.tenant_id)}
            </Link>
          ) : (
            <span className="font-medium">No studio</span>
          )}
          <span className="text-brand-muted">{formatCount(flag.calls)} calls</span>
          {flagLabels(flag).map((label) => (
            <span
              key={label}
              className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-900"
            >
              {label}
            </span>
          ))}
        </li>
      ))}
    </ul>
  );
}

export function ErrorNotice({ message }: { message: string }) {
  return (
    <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-900">
      <p className="font-semibold">Couldn&apos;t load usage data.</p>
      <p className="mt-1">{message}</p>
      <p className="mt-1 text-red-800">
        Check that migration 20261022120000_mindbody_api_calls.sql is applied to this database.
      </p>
    </div>
  );
}

export function triggerLabel(trigger: string | null): string {
  if (!trigger) return "—";
  return trigger.replace(/_/g, " ");
}
