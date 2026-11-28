import { NextRequest, NextResponse } from "next/server";
import { updateStore } from "@/lib/store";
import { applyAnswerEdits } from "@/lib/apply/status";
import { nowIso } from "@/lib/text";

export const dynamic = "force-dynamic";

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  const action = body?.action as string | undefined;
  const result = await updateStore(async (store) => {
    const record = store.applications.find((item) => item.id === id);
    if (!record) return null;
    if (action === "reject") record.status = "rejected";
    else if (action === "approve") {
      record.status = record.questions.some((q) => q.required && q.needsUser && !q.answer.trim()) ? "needs_input" : "approved";
    } else if (action === "save_answers" && Array.isArray(body.answers)) {
      applyAnswerEdits(
        record,
        body.answers.filter((item: { id?: string; answer?: string }) => typeof item?.id === "string").map((item: { id: string; answer?: string }) => ({
          id: item.id,
          answer: String(item.answer || ""),
        }))
      );
    } else {
      return { error: "Unknown action" };
    }
    record.updatedAt = nowIso();
    return record;
  });
  if (!result) return NextResponse.json({ error: "Application not found" }, { status: 404 });
  if (!("id" in result)) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ application: result });
}
