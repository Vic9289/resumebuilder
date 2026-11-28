import { NextRequest, NextResponse } from "next/server";
import { classifyTailorInput } from "@/lib/tailor/input";
import { tailorProfile } from "@/lib/tailor";
import { fetchJobFromUrl } from "@/lib/boards/fetch-jobs";
import { updateStore } from "@/lib/store";
import { nowIso, uid } from "@/lib/text";
import type { ResumeVersion } from "@/types/builder";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const classified = classifyTailorInput(String(body?.text || ""));
  if (classified.kind === "blocked") return NextResponse.json({ error: classified.message }, { status: 400 });
  const includeCoverLetter = body?.coverLetter !== false;
  try {
    let title = String(body?.title || "").trim();
    let company = String(body?.company || "").trim();
    let description = classified.kind === "text" ? classified.text : "";
    let posting = null;
    const url = classified.kind === "url" ? classified.url : "";
    if (classified.kind === "url") {
      const fetched = await fetchJobFromUrl(classified.url);
      posting = fetched.posting;
      title = title || fetched.title;
      company = company || fetched.company;
      description = fetched.description;
    }
    if (!description.trim()) return NextResponse.json({ error: "No job description found." }, { status: 400 });
    const saved = await updateStore(async (store) => {
      const tailored = await tailorProfile(store.profile, { title: title || "Role", company: company || "Company", description }, includeCoverLetter);
      const version: ResumeVersion = {
        id: uid("ver"),
        label: `${title || "Role"} — ${company || "Company"}`,
        template: store.settings.template,
        profile: tailored.profile,
        provider: tailored.provider,
        jobTitle: title,
        companyName: company,
        jobUrl: url,
        coverLetter: tailored.coverLetter,
        keywords: tailored.keywords,
        notes: tailored.notes,
        createdAt: nowIso(),
      };
      store.versions.unshift(version);
      store.versions = store.versions.slice(0, 50);
      return { version, posting };
    });
    return NextResponse.json(saved);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Tailoring failed" }, { status: 400 });
  }
}
