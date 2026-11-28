import { NextRequest, NextResponse } from "next/server";
import type { Profile, TemplateId } from "@/types/builder";
import { renderProfilePdf } from "@/lib/render-profile-pdf";
import { safeFilename } from "@/lib/text";
import { updateStore } from "@/lib/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  let profile = body?.profile as Profile | undefined;
  let template = (body?.template || "classic") as TemplateId;
  if (body?.versionId && !profile) {
    const store = await updateStore(async (current) => current);
    const version = store.versions.find((item) => item.id === body.versionId);
    if (!version) return NextResponse.json({ error: "Resume version not found." }, { status: 404 });
    profile = version.profile;
    template = version.template;
  }
  if (!profile?.contact) return NextResponse.json({ error: "Missing resume profile." }, { status: 400 });
  if (!profile.contact.fullName?.trim() && profile.experiences.length === 0) {
    return NextResponse.json({ error: "Add your name before exporting." }, { status: 400 });
  }
  if (template !== "classic" && template !== "modern") template = "classic";
  try {
    const pdf = await renderProfilePdf(profile, template);
    const filename = `${safeFilename(profile.contact.fullName || "resume")}_resume.pdf`;
    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Failed to render PDF." }, { status: 500 });
  }
}
