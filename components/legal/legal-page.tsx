import Link from "next/link";

export function LegalPage({
  title,
  dateLine,
  children,
}: {
  title: string;
  dateLine: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-1 bg-slate-50 px-6 py-12">
      <article className="mx-auto min-w-0 max-w-2xl space-y-8 text-slate-700">
        <header className="space-y-2">
          <p className="text-sm font-semibold uppercase tracking-wide text-brand-link">
            Legal
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">
            {title}
          </h1>
          <p className="text-sm text-slate-500">{dateLine}</p>
        </header>
        {children}
        <p className="text-sm">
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
  children,
}: {
  number?: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold text-slate-900">
        {number ? `${number} ` : null}
        {title}
      </h2>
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
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  const className = "font-medium text-brand-link hover:underline";
  if (href.startsWith("mailto:") || href.startsWith("http")) {
    return (
      <a href={href} className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}
