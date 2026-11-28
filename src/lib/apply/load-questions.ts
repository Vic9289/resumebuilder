import type { JobPosting, ScreeningQuestion } from "@/types/builder";
import type { Profile } from "@/types/builder";
import { assertBoardToken, assertExternalId } from "@/lib/boards/normalize";
import { questionsFromAshbyForm, questionsFromGreenhouse, questionsFromLeverHtml } from "@/lib/apply/questions";

const UA = "ResumeBuilder/0.1 (personal job search; public board APIs)";

async function getText(url: string, init?: RequestInit): Promise<{ ok: boolean; status: number; text: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: { "User-Agent": UA, Accept: "application/json,text/html", ...(init?.headers || {}) },
    });
    return { ok: res.ok, status: res.status, text: await res.text() };
  } finally {
    clearTimeout(timer);
  }
}

export async function loadQuestions(
  job: JobPosting,
  profile: Profile
): Promise<{ questions: ScreeningQuestion[]; notes: string[] }> {
  const target = { company: job.company, title: job.title };
  try {
    if (job.source === "greenhouse") {
      const board = assertBoardToken(job.board);
      const id = assertExternalId(job.externalId);
      const res = await getText(`https://boards-api.greenhouse.io/v1/boards/${board}/jobs/${id}?questions=true`);
      if (!res.ok) throw new Error(`Greenhouse questions HTTP ${res.status}`);
      const body = JSON.parse(res.text) as { questions?: unknown[]; demographic_questions?: unknown[] };
      const questions = [
        ...questionsFromGreenhouse(body.questions, profile, target),
        ...questionsFromGreenhouse(body.demographic_questions, profile, target).map((q) => ({
          ...q,
          required: false,
          needsUser: true,
          answer: "",
          reason: q.reason || "Voluntary demographic question. Left blank unless you fill it in.",
        })),
      ];
      return { questions, notes: ["Loaded screening questions from the Greenhouse job board API."] };
    }
    if (job.source === "lever") {
      const res = await getText(job.applyUrl);
      if (!res.ok) throw new Error(`Lever apply form HTTP ${res.status}`);
      return {
        questions: questionsFromLeverHtml(res.text, profile, target),
        notes: ["Loaded custom questions from the public Lever application form. Standard fields are filled from your profile."],
      };
    }
    const board = assertBoardToken(job.board);
    const id = assertExternalId(job.externalId);
    const query = `query ApiJobPosting($organizationHostedJobsPageName: String!, $jobPostingId: String!) {
      jobPosting(organizationHostedJobsPageName: $organizationHostedJobsPageName, jobPostingId: $jobPostingId) {
        applicationForm { sections { fieldEntries { isRequired field } } }
      }
    }`;
    const res = await getText("https://jobs.ashbyhq.com/api/non-user-graphql?op=ApiJobPosting", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        operationName: "ApiJobPosting",
        query,
        variables: { organizationHostedJobsPageName: board, jobPostingId: id },
      }),
    });
    if (!res.ok) throw new Error(`Ashby form HTTP ${res.status}`);
    const body = JSON.parse(res.text) as {
      data?: { jobPosting?: { applicationForm?: { sections?: unknown[] } } };
    };
    const sections = body.data?.jobPosting?.applicationForm?.sections || [];
    return {
      questions: questionsFromAshbyForm(sections, profile, target),
      notes: ["Loaded the Ashby application form through the public job-board GraphQL API."],
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not load questions";
    return {
      questions: [
        {
          id: "questions-unavailable",
          label: "Custom screening questions could not be loaded. Review the employer form before a live submit.",
          fieldName: "questions_unavailable",
          required: true,
          type: "text",
          draft: "",
          answer: "",
          needsUser: true,
          reason: message,
        },
      ],
      notes: [message],
    };
  }
}
