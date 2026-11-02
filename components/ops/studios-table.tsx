"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";

export interface StudioRow {
  key: string;
  href: string | null;
  name: string;
  portal: string;
  site: string;
  calls: number;
  share: string;
  cost: string;
  errors: number;
  topReason: string;
}

const formatCount = (value: number) => new Intl.NumberFormat("en-US").format(value);

/** The month's studios, busiest first, with a search box (name, portal or site). */
export function StudiosTable({ rows }: { rows: StudioRow[] }) {
  const [query, setQuery] = useState("");
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter(
      (row) =>
        row.name.toLowerCase().includes(needle) ||
        row.portal.includes(needle) ||
        row.site.includes(needle)
    );
  }, [rows, query]);

  return (
    <div className="mt-3 space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative block w-full max-w-sm">
          <span className="sr-only">Search studios</span>
          <Search
            aria-hidden
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-muted"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by studio, portal or site"
            className="block w-full rounded-md border border-brand-border bg-white py-2 pl-9 pr-3 text-sm text-brand-ink placeholder:text-brand-muted focus:outline-none focus:ring-2 focus:ring-brand-accent"
          />
        </label>
        <p className="text-xs text-brand-muted" aria-live="polite">
          {query.trim() ? `${visible.length} of ${rows.length} studios` : `${rows.length} studios`}
        </p>
      </div>

      {visible.length === 0 ? (
        <p className="py-4 text-sm text-brand-muted">No studio matches “{query.trim()}”.</p>
      ) : (
        <div className="max-h-[36rem] overflow-auto">
          <table className="w-full min-w-[720px] text-left text-sm tabular-nums">
            <thead className="sticky top-0 bg-white text-xs text-brand-muted">
              <tr>
                <th className="py-2 pr-4 font-medium">Studio</th>
                <th className="py-2 pr-4 font-medium">Portal</th>
                <th className="py-2 pr-4 font-medium">Site</th>
                <th className="py-2 pr-4 text-right font-medium">Calls</th>
                <th className="py-2 pr-4 text-right font-medium">Share</th>
                <th className="py-2 pr-4 text-right font-medium">Est. cost</th>
                <th className="py-2 pr-4 text-right font-medium">Errors</th>
                <th className="py-2 font-medium">Top reason</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => (
                <tr key={row.key} className="border-t border-brand-border">
                  <td className="py-2 pr-4">
                    {row.href ? (
                      <Link href={row.href} className="font-medium text-brand-link hover:underline">
                        {row.name}
                      </Link>
                    ) : (
                      <span className="text-brand-muted">{row.name}</span>
                    )}
                  </td>
                  <td className="py-2 pr-4">{row.portal}</td>
                  <td className="py-2 pr-4">{row.site}</td>
                  <td className="py-2 pr-4 text-right font-medium">{formatCount(row.calls)}</td>
                  <td className="py-2 pr-4 text-right">{row.share}</td>
                  <td className="py-2 pr-4 text-right">{row.cost}</td>
                  <td className="py-2 pr-4 text-right">{formatCount(row.errors)}</td>
                  <td className="py-2 capitalize">{row.topReason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
