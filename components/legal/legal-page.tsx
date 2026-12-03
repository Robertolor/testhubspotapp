import Link from "next/link";

export function LegalPage({
  title,
  dateLine,
  actions,
  children,
}: {
  title: string;
  dateLine: string;
  /** Shown under the date line on screen, never on paper (print, download). */
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-1 bg-slate-50 px-6 py-12 print:bg-white print:p-0">
      <article className="mx-auto min-w-0 max-w-2xl space-y-8 text-slate-700">
        <header className="space-y-2">
          <p className="text-sm font-semibold uppercase tracking-wide text-brand-link">
            Legal
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">
            {title}
          </h1>
          <p className="text-sm text-slate-500">{dateLine}</p>
          {actions ? (
            <div className="flex flex-wrap items-center gap-3 pt-2 print:hidden">
              {actions}
            </div>
          ) : null}
        </header>
        {children}
        <p className="text-sm print:hidden">
          <Link href="/" className="text-brand-link hover:underline">
            ← Back to home
          </Link>
        </p>
      </article>
    </div>
  );
}

export function LegalSection({
  number,
  title,
  level = 2,
  children,
}: {
  number?: string;
  title: string;
  /** 3 when the section sits under another heading, as in the Terms pop-up. */
  level?: 2 | 3;
  children: React.ReactNode;
}) {
  const Heading = level === 3 ? "h3" : "h2";
  return (
    <section className="space-y-3">
      <Heading
        className={
          level === 3
            ? "text-base font-semibold text-slate-900"
            : "text-lg font-semibold text-slate-900"
        }
      >
        {number ? `${number} ` : null}
        {title}
      </Heading>
      {children}
    </section>
  );
}

export function LegalList({ children }: { children: React.ReactNode }) {
  return <ul className="list-disc space-y-1 pl-5">{children}</ul>;
}

export function LegalTable({
  headers,
  rows,
}: {
  headers: readonly string[];
  rows: readonly (readonly React.ReactNode[])[];
}) {
  return (
    <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-50 text-slate-900">
          <tr>
            {headers.map((header) => (
              <th key={header} className="px-3 py-2 font-semibold">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 align-top">
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((cell, cellIndex) => (
                <td
                  key={cellIndex}
                  className={
                    cellIndex === 0
                      ? "px-3 py-2 font-medium text-slate-900"
                      : "px-3 py-2"
                  }
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function LegalLink({
  href,
  newTab = false,
  children,
}: {
  href: string;
  /** Open pages in a new tab, so a pop-up showing the text stays open. */
  newTab?: boolean;
  children: React.ReactNode;
}) {
  const className = "font-medium text-brand-link hover:underline";
  if (href.startsWith("mailto:")) {
    return (
      <a href={href} className={className}>
        {children}
      </a>
    );
  }
  const tabProps = newTab
    ? { target: "_blank", rel: "noopener noreferrer" }
    : {};
  const newTabHint = newTab ? (
    <span className="sr-only"> (opens in a new tab)</span>
  ) : null;
  if (href.startsWith("http")) {
    return (
      <a href={href} className={className} {...tabProps}>
        {children}
        {newTabHint}
      </a>
    );
  }
  return (
    <Link href={href} className={className} {...tabProps}>
      {children}
      {newTabHint}
    </Link>
  );
}
