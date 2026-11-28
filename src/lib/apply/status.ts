import type { ApplicationRecord, ApplicationStatus, ResumeVersion, ScreeningQuestion } from "@/types/builder";
import type { JobPosting } from "@/types/builder";
import { blockingQuestions } from "@/lib/apply/questions";
import { uid, nowIso } from "@/lib/text";

export function initialApplicationStatus(questions: ScreeningQuestion[]): ApplicationStatus {
  return blockingQuestions(questions).length ? "needs_input" : "queued";
}

export function createApplicationRecord(options: {
  job: JobPosting;
  version: ResumeVersion;
  questions: ScreeningQuestion[];
  notes: string[];
  autoApply: boolean;
  coverLetter: string | null;
}): ApplicationRecord {
  const now = nowIso();
  return {
    id: uid("app"),
    job: options.job,
    status: initialApplicationStatus(options.questions),
    resumeVersionId: options.version.id,
    resumeLabel: options.version.label,
    coverLetter: options.coverLetter,
    questions: options.questions,
    payload: null,
    mode: options.autoApply ? "auto" : "review",
    createdAt: now,
    updatedAt: now,
    notes: options.notes,
  };
}

export function applyAnswerEdits(record: ApplicationRecord, answers: { id: string; answer: string }[]) {
  for (const answer of answers) {
    const question = record.questions.find((item) => item.id === answer.id);
    if (question) question.answer = answer.answer;
  }
  if (record.status === "needs_input" || record.status === "queued" || record.status === "approved") {
    record.status = blockingQuestions(record.questions).length ? "needs_input" : record.status === "approved" ? "approved" : "queued";
  }
  record.updatedAt = nowIso();
}
