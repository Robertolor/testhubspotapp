import { redirect } from "next/navigation";
import { getOperatorSession } from "@/lib/auth/operator";

const ERRORS: Record<string, string> = {
  invalid: "That password isn't right.",
  locked: "Too many attempts. Try again in 15 minutes.",
  setup: "Admin login isn't set up yet: OPS_ADMIN_PASSWORD_HASH is missing in Vercel.",
  secret:
    "OPS_SESSION_SECRET in Vercel isn't usable: it must be at least 32 characters and different from SESSION_SECRET. The Vercel logs (ops_access) say which.",
};

export default async function OpsLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  if (await getOperatorSession()) redirect("/ops");
  const { error } = await searchParams;
  const message = typeof error === "string" ? ERRORS[error] : undefined;

  return (
    <main className="mx-auto w-full max-w-sm px-6 py-16">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-muted">
        Method Data · internal
      </p>
      <h1 className="mt-1 text-2xl font-semibold text-brand-ink">Ops sign-in</h1>
      <form method="post" action="/api/ops/login" className="mt-6 space-y-4">
        <div>
          <label htmlFor="password" className="block text-sm font-medium text-brand-ink">
            Admin password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            autoFocus
            aria-describedby={message ? "login-error" : undefined}
            className="mt-1 block w-full rounded-md border border-brand-border bg-white px-3 py-2 text-sm text-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-accent"
          />
        </div>
        {message ? (
          <p id="login-error" role="alert" className="text-sm text-red-700">
            {message}
          </p>
        ) : null}
        <button
          type="submit"
          className="w-full rounded-md bg-brand-accent px-4 py-2 text-sm font-semibold text-white hover:bg-brand-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:ring-offset-2"
        >
          Sign in
        </button>
      </form>
    </main>
  );
}
