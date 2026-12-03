import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isOpsDashboardEnabled } from "@/lib/ops/config";

export const metadata: Metadata = {
  title: "Method Data ops",
  robots: { index: false, follow: false },
};

/** Internal area for Method Data staff. Hidden unless OPS_DASHBOARD_ENABLED=true. */
export default function OpsLayout({ children }: { children: React.ReactNode }) {
  if (!isOpsDashboardEnabled()) notFound();
  return <div className="flex min-h-0 flex-1 flex-col bg-brand-paper">{children}</div>;
}
