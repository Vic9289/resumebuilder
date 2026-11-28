import { NextRequest, NextResponse } from "next/server";
import { importResumeBuffer } from "@/lib/import/extract-text";
import { updateStore } from "@/lib/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a PDF, DOCX, or TXT file." }, { status: 400 });
  if (file.size > 10 * 1024 * 1024) return NextResponse.json({ error: "File is larger than 10 MB." }, { status: 413 });
  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const imported = await importResumeBuffer(file.name, buffer);
    await updateStore(async (store) => {
      store.profile = imported.profile;
      store.settings.profileSource = "import";
      store.seedApplied = true;
      return store;
    });
    return NextResponse.json(imported);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Import failed" }, { status: 400 });
  }
}
