import Link from "next/link";
import { getOperatorSession } from "@/lib/auth/operator";
import { redirect } from "next/navigation";

export default async function OpsSecureLayout({ children }: { children: React.ReactNode }) {
  // Pages check again with requireOperator (and log the view).
  if (!(await getOperatorSession())) redirect("/ops/login");

  return (
    <>
      <header className="border-b border-brand-border bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-muted">
              Method Data · internal
            </p>
            <Link href="/ops" className="text-base font-semibold text-brand-ink hover:underline">
              Mindbody usage
            </Link>
          </div>
          <form method="post" action="/api/ops/logout">
            <button
              type="submit"
              className="rounded-md px-3 py-1.5 text-sm font-medium text-brand-muted hover:bg-brand-paper hover:text-brand-ink"
            >
              Sign out
            </button>
          </form>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-6 py-8">{children}</main>
    </>
  );
}
