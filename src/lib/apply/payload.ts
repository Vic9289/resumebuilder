import type { ApplicationPayload, JobPosting, ScreeningQuestion } from "@/types/builder";
import type { Profile } from "@/types/builder";
import { profileToText } from "@/lib/profile";
import { safeFilename, splitName } from "@/lib/text";
import { blockingQuestions, resolveAnswer } from "@/lib/apply/questions";

export function buildPayload(options: {
  job: JobPosting;
  profile: Profile;
  questions: ScreeningQuestion[];
  coverLetter: string | null;
  dryRun: boolean;
}): ApplicationPayload {
  const { job, profile, questions, coverLetter, dryRun } = options;
  const name = splitName(profile.contact.fullName);
  const filename = `${safeFilename(profile.contact.fullName || "resume")}_resume.pdf`;
  const warnings: string[] = [];
  if (dryRun) warnings.push("Dry run only. Nothing was submitted.");
  if (!name.first) warnings.push("Full name is blank.");
  if (!profile.contact.email.trim()) warnings.push("Email is blank.");
  const fields: ApplicationPayload["fields"] = [];
  const endpoint =
    job.source === "greenhouse"
      ? `https://boards-api.greenhouse.io/v1/boards/${job.board}/jobs/${job.externalId}`
      : job.applyUrl;

  if (job.source === "greenhouse") {
    fields.push(
      { name: "first_name", value: name.first, kind: "text" },
      { name: "last_name", value: name.last, kind: "text" },
      { name: "email", value: profile.contact.email, kind: "text" },
      { name: "phone", value: profile.contact.phone, kind: "text" }
    );
  } else if (job.source === "lever") {
    const org = profile.experiences[0]?.company || "";
    fields.push(
      { name: "name", value: profile.contact.fullName, kind: "text" },
      { name: "email", value: profile.contact.email, kind: "text" },
      { name: "phone", value: profile.contact.phone, kind: "text" },
      { name: "org", value: org, kind: "text" },
      { name: "location", value: profile.contact.location, kind: "text" },
      { name: "urls[LinkedIn]", value: profile.contact.linkedinUrl, kind: "text" },
      { name: "urls[GitHub]", value: profile.contact.githubUrl, kind: "text" },
      { name: "urls[Portfolio]", value: profile.contact.portfolioUrl, kind: "text" }
    );
    if (!org) warnings.push("Lever asks for a current organization, and the profile has no experience yet.");
    if (!profile.contact.location.trim()) warnings.push("Lever asks for a location, and the profile location is blank.");
  } else {
    fields.push(
      { name: "_systemfield_name", value: profile.contact.fullName, kind: "text" },
      { name: "_systemfield_email", value: profile.contact.email, kind: "text" }
    );
  }

  for (const question of questions) {
    if (question.type === "file") continue;
    const value = resolveAnswer(question);
    if (!value) continue;
    fields.push({ name: question.fieldName, value, kind: "text" });
  }

  if (coverLetter) {
    const field = job.source === "greenhouse" ? "cover_letter_text" : "cover_letter";
    fields.push({ name: field, value: coverLetter, kind: "text" });
  }
  fields.push({ name: "resume", value: filename, kind: "file" });

  const unanswered = blockingQuestions(questions).map((q) => q.label);
  if (unanswered.length) {
    warnings.push("Required questions still need an answer. Live submit stays blocked until they are filled.");
  }

  return {
    dryRun,
    source: job.source,
    method: "POST",
    endpoint,
    contentType: job.source === "ashby" ? "application/json" : "multipart/form-data",
    fields,
    resume: { filename, bytes: 0, text: profileToText(profile) },
    coverLetter,
    unanswered,
    warnings,
  };
}
