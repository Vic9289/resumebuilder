import { describe, expect, it } from "vitest";
import { htmlToText } from "@/lib/text";
import { linesFromItems, parseResumeText } from "@/lib/import/parse-resume-text";
import { matchJobs, workplaceFrom } from "@/lib/match-jobs";
import { tailorHeuristically } from "@/lib/tailor/heuristic";
import { classifyTailorInput } from "@/lib/tailor/input";
import { normalizeAshbyJob, normalizeGreenhouseJob, normalizeLeverJob, parseBoardJobUrl } from "@/lib/boards/normalize";
import { draftQuestion, questionsFromGreenhouse, questionsFromLeverHtml } from "@/lib/apply/questions";
import { buildPayload } from "@/lib/apply/payload";
import { createApplicationRecord, initialApplicationStatus } from "@/lib/apply/status";
import { emptyProfile } from "@/lib/profile";
import type { JobPosting, Profile, ResumeVersion } from "@/types/builder";

const SAMPLE = `
JANE DOE Email: jane@example.com
LinkedIn: linkedin.com/in/jane-doe Mobile: (555) 010-0101

Education
Example University — College of Arts | Grad Date: May 2024
B.S. Computer Science - GPA: 3.80/4.0
Relevant Coursework: Algorithms, Databases,
and Operating Systems.

Work Experience
Example Corp | May 2023 - Aug 2023
Software Engineering Intern
• Built a Python service that cut batch runtime,
and added tracing.
• Wrote Go libraries for internal APIs

Acme Labs | 2022 - March 2023
Research Assistant
• Studied scheduling systems

Projects
Process Monitoring System Python
• Monitors disk usage
• Offers recommendations
Roguelike Chess Game Developer Java
• Built a turn-based timer with LibGDX
and a simple AI opponent.

Skills
Languages: Python, Go, Java

Achievements
• Dean's List 2023

Activities
Research
• Assisted a lab study on scheduling.
Community Service
• Tutored students weekly
`;

function profile(): Profile {
  return parseResumeText(SAMPLE).profile;
}

describe("resume import", () => {
  it("reconstructs columns into a company and date line", () => {
    const lines = linesFromItems([
      { str: "Example Corp", x: 40, y: 500, width: 70 },
      { str: "May 2023 - Aug 2023", x: 360, y: 500, width: 110 },
    ]);
    expect(lines[0]).toContain("Example Corp");
    expect(lines[0]).toContain("May 2023 - Aug 2023");
    expect(lines[0]).toContain("|");
  });

  it("parses contact, roles, education, projects, and activities", () => {
    const { profile: parsed } = parseResumeText(SAMPLE);
    expect(parsed.contact.fullName).toBe("JANE DOE");
    expect(parsed.contact.email).toBe("jane@example.com");
    expect(parsed.contact.phone).toContain("555");
    expect(parsed.contact.linkedinUrl).toBe("https://linkedin.com/in/jane-doe");
    expect(parsed.education[0].institution).toContain("Example University");
    expect(parsed.education[0].gpa).toBe("3.80/4.0");
    expect(parsed.education[0].honors[0]).toContain("Operating Systems");
    expect(parsed.experiences).toHaveLength(2);
    expect(parsed.experiences[0].company).toBe("Example Corp");
    expect(parsed.experiences[0].title).toBe("Software Engineering Intern");
    expect(parsed.experiences[0].bullets[0]).toContain("added tracing");
    expect(parsed.projects.map((project) => project.name)).toEqual([
      "Process Monitoring System",
      "Roguelike Chess Game Developer",
    ]);
    expect(parsed.projects[0].technologies).toEqual(["Python"]);
    expect(parsed.projects[1].technologies).toEqual(["Java"]);
    expect(parsed.projects[1].bullets[0]).toContain("AI opponent");
    expect(parsed.skills[0].items).toContain("Python");
    expect(parsed.certifications[0]).toContain("Dean's List");
    expect(parsed.extras[0].entries.map((entry) => entry.title)).toEqual(["Research", "Community Service"]);
  });
});

describe("job matching", () => {
  const jobs: JobPosting[] = [
    baseJob({ title: "Senior Software Engineer", location: "Remote - US", workplace: "remote", description: "python services" }),
    baseJob({ title: "Product Marketing Manager", location: "Austin, TX", workplace: "onsite", description: "brand campaigns" }),
    baseJob({ title: "Accountant", location: "Austin, TX", workplace: "onsite", description: "ledger" }),
  ];

  it("keeps title, location, remote, and keyword filters", () => {
    const matches = matchJobs(jobs, {
      titles: ["Software Engineer"],
      locations: [],
      remote: "remote",
      keywords: ["python"],
      boards: [],
    });
    expect(matches.map((row) => row.job.title)).toEqual(["Senior Software Engineer"]);
    expect(workplaceFrom("Seattle", {})).toBe("onsite");
    expect(workplaceFrom("Remote - US", {})).toBe("remote");
    expect(workplaceFrom("San Francisco", { remote: true, workplaceType: "Hybrid" })).toBe("hybrid");
  });
});

describe("tailoring", () => {
  it("reorders relevant experience without inventing employers", () => {
    const parsed = profile();
    const result = tailorHeuristically(parsed, {
      title: "Software Engineer",
      company: "Northwind",
      description: "Build Python services, tracing, and Go libraries for internal APIs.",
    }, true);
    expect(result.provider).toBe("heuristic");
    expect(result.profile.experiences.map((exp) => exp.company)).toEqual(["Example Corp", "Acme Labs"]);
    expect(result.profile.experiences[0].bullets[0].toLowerCase()).toContain("python");
    expect(result.profile.summary).toContain("Northwind");
    expect(result.coverLetter).toContain("Example Corp");
    expect(result.coverLetter).not.toContain("invented employer");
  });

  it("refuses LinkedIn links", () => {
    expect(classifyTailorInput("https://www.linkedin.com/jobs/view/1").kind).toBe("blocked");
    expect(classifyTailorInput("We need a python engineer").kind).toBe("text");
  });
});

describe("boards and applications", () => {
  it("normalizes the three public board payloads and job URLs", () => {
    const greenhouse = normalizeGreenhouseJob("stripe", {
      id: 42,
      title: "Engineer",
      company_name: "Stripe",
      absolute_url: "https://boards.greenhouse.io/stripe/jobs/42",
      location: { name: "Remote" },
      content: "&lt;p&gt;Build &amp; ship&lt;/p&gt;",
      departments: [{ name: "Engineering" }],
    });
    expect(greenhouse.company).toBe("Stripe");
    expect(greenhouse.description).toContain("Build & ship");
    expect(htmlToText("&lt;p&gt;Hello&lt;/p&gt;")).toBe("Hello");

    const lever = normalizeLeverJob("spotify", {
      id: "abc123",
      text: "Platform Engineer",
      categories: { location: "Stockholm", team: "Platform" },
      workplaceType: "onsite",
      descriptionPlain: "APIs",
      hostedUrl: "https://jobs.lever.co/spotify/abc123",
      applyUrl: "https://jobs.lever.co/spotify/abc123/apply",
    });
    expect(lever.applyUrl).toContain("/apply");
    expect(lever.workplace).toBe("onsite");

    const ashby = normalizeAshbyJob("notion", {
      id: "job-1",
      title: "Software Engineer",
      location: "San Francisco",
      isRemote: true,
      workplaceType: "Hybrid",
      descriptionPlain: "Developer platform",
      jobUrl: "https://jobs.ashbyhq.com/notion/job-1",
      applyUrl: "https://jobs.ashbyhq.com/notion/job-1/application",
    });
    expect(ashby.workplace).toBe("hybrid");
    expect(parseBoardJobUrl("https://jobs.lever.co/spotify/abc123/apply")?.externalId).toBe("abc123");
    expect(parseBoardJobUrl("https://boards.greenhouse.io/embed/job_app?for=stripe&token=42")?.token).toBe("stripe");
    expect(parseBoardJobUrl("https://jobs.ashbyhq.com/notion/job-1/application")?.externalId).toBe("job-1");
  });

  it("flags sponsorship questions and drafts safe answers", () => {
    const parsed = profile();
    const questions = questionsFromGreenhouse(
      [
        { label: "LinkedIn Profile", required: true, fields: [{ name: "question_1", type: "input_text", values: [] }] },
        {
          label: "Will you require sponsorship?",
          required: true,
          fields: [{ name: "question_2", type: "multi_value_single_select", values: [{ label: "Yes", value: "1" }, { label: "No", value: "0" }] }],
        },
        { label: "Gender", required: false, fields: [{ name: "question_3", type: "multi_value_single_select", values: [{ label: "Decline", value: "0" }] }] },
        { label: "How did you hear about this job?", required: false, fields: [{ name: "question_4", type: "input_text", values: [] }] },
      ],
      parsed,
      { company: "Example", title: "Engineer" }
    );
    const linkedin = questions.find((q) => q.fieldName === "question_1");
    const sponsor = questions.find((q) => q.fieldName === "question_2");
    const gender = questions.find((q) => q.fieldName === "question_3");
    const heard = questions.find((q) => q.fieldName === "question_4");
    expect(linkedin?.draft).toContain("linkedin.com/in/jane-doe");
    expect(linkedin?.needsUser).toBe(false);
    expect(sponsor?.needsUser).toBe(true);
    expect(sponsor?.answer).toBe("");
    expect(gender?.draft).toBe("");
    expect(gender?.needsUser).toBe(true);
    expect(heard?.draft).toBe("Company careers page");
    expect(initialApplicationStatus(questions)).toBe("needs_input");
  });

  it("builds a greenhouse dry-run payload with real field names", () => {
    const parsed = profile();
    const job = baseJob({ source: "greenhouse", board: "stripe", externalId: "42" });
    const sponsor = draftQuestion(
      { label: "Will you require sponsorship?", fieldName: "question_2", required: true, type: "select", options: [{ label: "No", value: "0" }] },
      parsed,
      { company: job.company, title: job.title }
    );
    const payload = buildPayload({ job, profile: parsed, questions: [sponsor], coverLetter: "Hello", dryRun: true });
    expect(payload.dryRun).toBe(true);
    expect(payload.endpoint).toBe("https://boards-api.greenhouse.io/v1/boards/stripe/jobs/42");
    expect(payload.fields.find((field) => field.name === "first_name")?.value).toBe("JANE");
    expect(payload.fields.find((field) => field.name === "last_name")?.value).toBe("DOE");
    expect(payload.fields.find((field) => field.name === "email")?.value).toBe("jane@example.com");
    expect(payload.fields.find((field) => field.name === "question_2")).toBeUndefined();
    expect(payload.unanswered).toContain("Will you require sponsorship?");
    expect(payload.fields.find((field) => field.name === "cover_letter_text")?.value).toBe("Hello");
    expect(payload.resume.text).toContain("Example Corp");
  });

  it("reads custom questions from a Lever form", () => {
    const html = `
      <form>
        <input type="text" name="name" />
        <input type="hidden" value='{"text":"Work authorization"}' />
        <input type="checkbox" name="cards[abc][field0]" value="Yes" />
        <input type="checkbox" name="cards[abc][field0]" value="No" />
      </form>`;
    const questions = questionsFromLeverHtml(html, emptyProfile(), { company: "Spotify", title: "Engineer" });
    expect(questions).toHaveLength(1);
    expect(questions[0].label).toBe("Work authorization");
    expect(questions[0].needsUser).toBe(true);
    expect(questions[0].options?.map((option) => option.label)).toEqual(["Yes", "No"]);
  });

  it("starts a review-mode application in the queue", () => {
    const parsed = profile();
    const job = baseJob({});
    const version: ResumeVersion = {
      id: "ver_1",
      label: "Engineer — Northwind",
      template: "classic",
      profile: parsed,
      provider: "heuristic",
      createdAt: new Date().toISOString(),
    };
    const record = createApplicationRecord({
      job,
      version,
      questions: [],
      notes: ["local"],
      autoApply: false,
      coverLetter: null,
    });
    expect(record.status).toBe("queued");
    expect(record.mode).toBe("review");
    expect(record.resumeVersionId).toBe("ver_1");
  });
});

function baseJob(overrides: Partial<JobPosting>): JobPosting {
  return {
    id: "greenhouse:northwind:1",
    source: "greenhouse",
    board: "northwind",
    externalId: "1",
    title: "Engineer",
    company: "Northwind",
    location: "Remote",
    workplace: "remote",
    url: "https://boards.greenhouse.io/northwind/jobs/1",
    applyUrl: "https://boards.greenhouse.io/northwind/jobs/1",
    description: "Build software",
    departments: [],
    ...overrides,
  };
}
