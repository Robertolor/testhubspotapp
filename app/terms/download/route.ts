import {
  getCurrentTerms,
  termsDownloadFilename,
  termsDownloadText,
} from "@/lib/terms/document";
import { getAppUrl } from "@/lib/utils";

/** A copy of the current Terms customers can store (UK E-Commerce Regulations reg 9(3)). */
export function GET() {
  const terms = getCurrentTerms();
  const body = termsDownloadText(terms, {
    appUrl: getAppUrl(),
    downloadedAt: new Date(),
  });
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="${termsDownloadFilename(terms)}"`,
      "Cache-Control": "no-store",
    },
  });
}
