import { NextResponse } from "next/server";
import { serve } from "inngest/next";
import { inngest } from "@/lib/inngest/client";
import { inngestFunctions } from "@/lib/inngest/functions";

export const dynamic = "force-dynamic";

function notFound() {
  return NextResponse.json({ error: "Not found" }, { status: 404 });
}

const inngestEnabled = Boolean(process.env.INNGEST_SIGNING_KEY?.trim());

const handlers = inngestEnabled
  ? serve({
      client: inngest,
      functions: inngestFunctions,
    })
  : { GET: notFound, POST: notFound, PUT: notFound };

export const GET = handlers.GET;
export const POST = handlers.POST;
export const PUT = handlers.PUT;
