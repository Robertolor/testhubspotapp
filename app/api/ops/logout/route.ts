import { NextRequest, NextResponse } from "next/server";
import { clearOperatorCookie } from "@/lib/auth/operator";
import { logAppInfo } from "@/lib/log/safe";

export async function POST(request: NextRequest) {
  const response = NextResponse.redirect(new URL("/ops/login", request.url), 303);
  clearOperatorCookie(response);
  logAppInfo("ops_access", { outcome: "logout" });
  return response;
}
