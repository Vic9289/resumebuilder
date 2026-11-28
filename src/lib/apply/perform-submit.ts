import type { ApplicationRecord } from "@/types/builder";
import { updateStore } from "@/lib/store";
import { buildPayload } from "@/lib/apply/payload";
import { blockingQuestions } from "@/lib/apply/questions";
import { submitGreenhouse } from "@/lib/apply/greenhouse-submit";
import { submitWithBrowser } from "@/lib/apply/browser-submit";
import { liveApplyEnabled } from "@/lib/llm";
import { nowIso } from "@/lib/text";
import { renderProfilePdf } from "@/lib/render-profile-pdf";

export async function performSubmit(
  id: string,
  dryRun: boolean
): Promise<{ http: number; application?: ApplicationRecord; error?: string }> {
  if (!dryRun && !liveApplyEnabled()) {
    return {
      http: 400,
      error: "Live submit is off. Set AUTO_APPLY_LIVE=true to send a real application. Dry-run shows the exact payload without sending it.",
    };
  }
  return updateStore(async (store) => {
    const record = store.applications.find((item) => item.id === id);
    if (!record) return { http: 404, error: "Application not found" };
    if (record.status === "rejected") return { http: 400, error: "This application was rejected." };
    const version = store.versions.find((item) => item.id === record.resumeVersionId);
    const profile = version?.profile || store.profile;
    const template = version?.template || store.settings.template;
    const missingProfile = !profile.contact.fullName.trim() || !profile.contact.email.trim();
    if (!dryRun && (blockingQuestions(record.questions).length || missingProfile)) {
      return {
        http: 400,
        error: "Live submit needs your name, email, and an answer for every required question that was flagged.",
      };
    }
    const payload = buildPayload({
      job: record.job,
      profile,
      questions: record.questions,
      coverLetter: record.coverLetter,
      dryRun,
    });
    let pdf: Buffer | null = null;
    try {
      pdf = await renderProfilePdf(profile, template);
      payload.resume.bytes = pdf.length;
    } catch {
      payload.warnings.push("PDF render failed. The plain-text resume is included instead.");
    }
    if (!dryRun) {
      if (!pdf) {
        record.status = "failed";
        record.error = "Could not render the resume PDF.";
        record.payload = payload;
        record.updatedAt = nowIso();
        return { http: 500, application: record, error: record.error };
      }
      if (record.job.source === "greenhouse") {
        const sent = await submitGreenhouse({ ...payload, dryRun: false }, pdf);
        record.payload = { ...payload, dryRun: false };
        if (!sent.ok) {
          record.status = "failed";
          record.error = `Greenhouse returned HTTP ${sent.status}. ${sent.body.slice(0, 280)}`;
        } else {
          record.status = "submitted";
          record.submittedAt = nowIso();
          record.error = undefined;
        }
      } else {
        const sent = await submitWithBrowser({
          url: record.job.applyUrl,
          fields: payload.fields.filter((field) => field.kind === "text"),
          resumePdf: pdf,
          resumeFilename: payload.resume.filename,
        });
        record.payload = { ...payload, dryRun: false };
        if (!sent.ok) {
          record.status = "failed";
          record.error = sent.message;
        } else {
          record.status = "submitted";
          record.submittedAt = nowIso();
          record.error = undefined;
        }
      }
      record.updatedAt = nowIso();
      return { http: record.status === "failed" ? 502 : 200, application: record, error: record.error };
    }
    record.payload = payload;
    record.status = "dry_run";
    record.error = undefined;
    record.updatedAt = nowIso();
    return { http: 200, application: record };
  });
}
