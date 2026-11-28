import { NextRequest, NextResponse } from "next/server";
import type { JobPosting, ResumeVersion } from "@/types/builder";
import { updateStore } from "@/lib/store";
import { tailorProfile } from "@/lib/tailor";
import { loadQuestions } from "@/lib/apply/load-questions";
import { createApplicationRecord } from "@/lib/apply/status";
import { performSubmit } from "@/lib/apply/perform-submit";
import { liveApplyEnabled, llmStatus } from "@/lib/llm";
import { nowIso, uid } from "@/lib/text";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const store = await updateStore(async (current) => current);
  return NextResponse.json({
    applications: store.applications,
    autoApply: store.settings.autoApply,
    liveApply: liveApplyEnabled(),
    llm: llmStatus(),
  });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const job = body?.job as JobPosting | undefined;
  if (!job || !job.source || !job.externalId || !job.board || !job.title) {
    return NextResponse.json({ error: "A job from Greenhouse, Lever, or Ashby is required." }, { status: 400 });
  }
  if (job.source !== "greenhouse" && job.source !== "lever" && job.source !== "ashby") {
    return NextResponse.json({ error: "Only Greenhouse, Lever, and Ashby jobs can be queued." }, { status: 400 });
  }
  const includeCover = body?.coverLetter !== false;
  const queued = await updateStore(async (store) => {
    let version = body?.versionId ? store.versions.find((item) => item.id === body.versionId) : undefined;
    if (!version) {
      const tailored = await tailorProfile(
        store.profile,
        { title: job.title, company: job.company, description: job.description || "" },
        includeCover
      );
      version = {
        id: uid("ver"),
        label: `${job.title} — ${job.company}`,
        template: store.settings.template,
        profile: tailored.profile,
        provider: tailored.provider,
        jobTitle: job.title,
        companyName: job.company,
        jobUrl: job.url,
        coverLetter: tailored.coverLetter,
        keywords: tailored.keywords,
        notes: tailored.notes,
        createdAt: nowIso(),
      } satisfies ResumeVersion;
      store.versions.unshift(version);
      store.versions = store.versions.slice(0, 50);
    }
    const loaded = await loadQuestions(job, version.profile);
    const record = createApplicationRecord({
      job,
      version,
      questions: loaded.questions,
      notes: [...(version.notes || []), ...loaded.notes],
      autoApply: store.settings.autoApply,
      coverLetter: version.coverLetter ?? null,
    });
    store.applications.unshift(record);
    store.applications = store.applications.slice(0, 200);
    return { record, auto: store.settings.autoApply && record.status !== "needs_input" };
  });
  if (!queued.auto) return NextResponse.json({ application: queued.record });
  const submitted = await performSubmit(queued.record.id, !liveApplyEnabled());
  if (submitted.application) return NextResponse.json({ application: submitted.application });
  return NextResponse.json({ application: queued.record, error: submitted.error });
}
