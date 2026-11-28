import { NextRequest, NextResponse } from "next/server";
import { performSubmit } from "@/lib/apply/perform-submit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  const dryRun = body?.dryRun !== false;
  const result = await performSubmit(id, dryRun);
  if (result.application) {
    return NextResponse.json({ application: result.application, error: result.error }, { status: result.http });
  }
  return NextResponse.json({ error: result.error || "Submit failed" }, { status: result.http });
}
