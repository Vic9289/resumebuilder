import { RoleType, TailoredResume, CompanyIntel } from "@/types/resume";
import { callAgentWithRetry, stripMarkdownFences } from "@/lib/scrape/fetch-utils";
import { AgentProvider } from "@/lib/agents";
import { buildPrompt } from "./prompts";
import { renderPdfWithRetry } from "@/lib/pdf-render";
import { analyzePdfFill } from "@/lib/pdf-page-count";
import { ResumeDocument } from "@/components/pdf/resume-document";

const RESUME_SCHEMA = {
  type: "object",
  properties: {
    contact: {
      type: "object",
      properties: {
        fullName: { type: "string" },
        email: { type: "string" },
        phone: { type: "string" },
        location: { type: "string" },
        linkedinUrl: { type: "string" },
        githubUrl: { type: "string" },
        portfolioUrl: { type: "string" },
      },
      required: ["fullName", "email", "phone", "location", "linkedinUrl", "githubUrl", "portfolioUrl"],
      additionalProperties: false,
    },
    summary: { type: "string" },
    selectedExperiences: {
      type: "array",
      minItems: 1,
      maxItems: 4,
      items: {
        type: "object",
        properties: {
          originalId: { type: "string" },
          company: { type: "string" },
          title: { type: "string" },
          location: { type: "string" },
          startDate: { type: "string" },
          endDate: { type: "string" },
          bullets: {
            type: "array",
            minItems: 2,
            maxItems: 6,
            items: { type: "string" },
          },
        },
        required: ["originalId", "company", "title", "location", "startDate", "endDate", "bullets"],
        additionalProperties: false,
      },
    },
    selectedEducation: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          institution: { type: "string" },
          degree: { type: "string" },
          location: { type: "string" },
          graduationDate: { type: "string" },
          gpa: { type: "string" },
          honors: { type: "array", items: { type: "string" } },
        },
        required: ["id", "institution", "degree", "location", "graduationDate", "gpa", "honors"],
        additionalProperties: false,
      },
    },
    selectedProjects: {
      type: "array",
      minItems: 2,
      maxItems: 4,
      items: {
        type: "object",
        properties: {
          originalId: { type: "string" },
          name: { type: "string" },
          url: { type: "string" },
          technologies: { type: "array", items: { type: "string" } },
          bullets: {
            type: "array",
            minItems: 2,
            maxItems: 3,
            items: { type: "string" },
          },
        },
        required: ["originalId", "name", "url", "technologies", "bullets"],
        additionalProperties: false,
      },
    },
    skills: {
      type: "object",
      properties: {
        technical: {
          type: "array",
          minItems: 6,
          maxItems: 14,
          items: { type: "string" },
        },
        product: {
          type: "array",
          minItems: 1,
          maxItems: 5,
          items: { type: "string" },
        },
        soft: {
          type: "array",
          minItems: 1,
          maxItems: 4,
          items: { type: "string" },
        },
      },
      required: ["technical", "product", "soft"],
      additionalProperties: false,
    },
    certifications: { type: "array", items: { type: "string" } },
  },
  required: [
    "contact",
    "summary",
    "selectedExperiences",
    "selectedEducation",
    "selectedProjects",
    "skills",
    "certifications",
  ],
  additionalProperties: false,
};

interface ResumeJson {
  contact: Partial<TailoredResume["contact"]>;
  summary?: string;
  selectedExperiences?: TailoredResume["selectedExperiences"];
  selectedEducation?: TailoredResume["selectedEducation"];
  selectedProjects?: TailoredResume["selectedProjects"];
  skills?: { technical?: string[]; product?: string[]; soft?: string[] };
  certifications?: string[];
}

interface GenerateResumeOptions {
  provider?: AgentProvider;
  model?: "haiku" | "sonnet" | "opus";
  signal?: AbortSignal;
  timeoutMs?: number;
  onProgress?: (event: string, detail?: string) => void;
}

function expectedBulletCountForRoles(roleCount: number): number {
  if (roleCount <= 0) return 0;
  if (roleCount === 1) return 6;
  if (roleCount === 2) return 9;
  if (roleCount === 3) return 10;
  return 11;
}

function validateResumeFit(resume: ResumeJson, roleType: RoleType): string | null {
  const exps = resume.selectedExperiences || [];
  const effectiveRoleCount = Math.min(exps.length, 4);
  const expected = expectedBulletCountForRoles(effectiveRoleCount);
  const actual = exps.reduce((n, e) => n + (e.bullets?.length || 0), 0);

  if (effectiveRoleCount > 0 && actual < expected - 1) {
    return `Experience budget not met: got ${actual} total bullets across ${exps.length} role(s), expected ${expected}. For a ${roleType} resume with ${effectiveRoleCount} role(s), the mandatory budget is ${expected} bullets (1→6, 2→5+4, 3→4+3+3, 4+→4+3+2+2).`;
  }

  const summary = (resume.summary || "").trim();
  if (summary.length > 0 && !summary.endsWith(".")) {
    return `Summary must end with a period. Got: "${summary.slice(-40)}".`;
  }

  for (const e of exps) {
    for (const b of e.bullets || []) {
      if (b.length > 118) {
        return `Bullet too long (${b.length} chars, max 115): "${b.slice(0, 80)}..."`;
      }
    }
  }

  const projects = resume.selectedProjects || [];
  if (projects.length < 2 || projects.length > 4) {
    return `Must have 2-4 projects, got ${projects.length}.`;
  }
  for (const p of projects) {
    for (const b of p.bullets || []) {
      if (b.length > 118) {
        return `Project bullet too long (${b.length} chars, max 115): "${b.slice(0, 80)}..."`;
      }
    }
  }

  return null;
}

function assembleResume(
  parsed: ResumeJson,
  roleType: RoleType,
  companyName: string
): TailoredResume {
  const contact = parsed.contact || {};
  const skills = parsed.skills || {};
  return {
    roleType,
    companyName: companyName || "Unknown",
    jobTitle: "",
    contact: {
      fullName: contact.fullName || "",
      email: contact.email || "",
      phone: contact.phone || "",
      location: contact.location || "",
      linkedinUrl: contact.linkedinUrl || "",
      githubUrl: contact.githubUrl || "",
      portfolioUrl: contact.portfolioUrl || "",
    },
    summary: parsed.summary || "",
    selectedExperiences: Array.isArray(parsed.selectedExperiences) ? parsed.selectedExperiences : [],
    selectedEducation: Array.isArray(parsed.selectedEducation) ? parsed.selectedEducation : [],
    selectedProjects: Array.isArray(parsed.selectedProjects) ? parsed.selectedProjects : [],
    skills: [
      { label: "Technical", items: Array.isArray(skills.technical) ? skills.technical : [] },
      { label: "Product", items: Array.isArray(skills.product) ? skills.product : [] },
      { label: "Core", items: Array.isArray(skills.soft) ? skills.soft : [] },
    ].filter((c) => c.items.length > 0),
    certifications: Array.isArray(parsed.certifications) ? parsed.certifications : [],
  };
}

async function callAgentForJson(
  prompt: string,
  model: "haiku" | "sonnet" | "opus",
  timeoutMs: number,
  signal: AbortSignal | undefined,
  label: string,
  provider: AgentProvider | undefined
): Promise<ResumeJson> {
  const raw = await callAgentWithRetry(prompt, { model, timeoutMs, signal, label, provider });
  const cleaned = stripMarkdownFences(raw);
  try {
    return JSON.parse(cleaned) as ResumeJson;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `[${label}] failed to parse JSON: ${msg}. Raw (first 400 chars): ${raw.slice(0, 400)}`
    );
  }
}

async function renderFill(resume: TailoredResume): Promise<{ pages: number; minY: number; fillRatio: number }> {
  const buffer = await renderPdfWithRetry(<ResumeDocument resume={resume} />);
  return analyzePdfFill(buffer);
}

function buildTightenPrompt(basePrompt: string, prevJson: string, pages: number): string {
  return `${basePrompt}\n\n---\n\nYour PREVIOUS output rendered as ${pages} pages. THE RESUME MUST BE EXACTLY 1 PAGE.\n\nPrevious JSON (for reference):\n${prevJson}\n\nTighten the SAME content to fit on 1 page:\n- Target 80-100 chars per bullet (down from your previous lengths). Hard max 110 now.\n- Cut filler words ("that", "which", "in order to", "by leveraging"). Use numerals. Compress phrasing.\n- Do NOT reduce bullet COUNT below the budgeted minimum.\n- Do NOT change the candidate's actual work — only the wording.\n- Keep verb-led, keep all conventions.\n\nReturn the SAME JSON shape with tightened bullets. JSON only, no preamble.`;
}

function buildExpandPrompt(basePrompt: string, prevJson: string, fillRatio: number): string {
  const pct = Math.round(fillRatio * 100);
  return `${basePrompt}\n\n---\n\nYour PREVIOUS output only fills ~${pct}% of the page. The resume looks anemic — wasted whitespace at the bottom is a missed opportunity to land more keywords and impact.\n\nPrevious JSON (for reference):\n${prevJson}\n\nFILL the page densely while keeping it to EXACTLY 1 page:\n- Add an extra project (target 3-4 projects total) if you currently have fewer than 3.\n- Bump each project to 3 bullets (currently you may have only 1-2).\n- Ensure Education has a "Relevant Coursework" line listing 4-5 courses (named courses from the candidate's UCSD ECE background).\n- Lengthen existing bullets toward 100-115 chars with concrete tools, methods, named libraries — without inventing new facts.\n- Skills: include 12-14 technical, 4-5 product, 3-4 core.\n- Keep verb-led, keep all conventions, do NOT invent new claims.\n\nReturn the SAME JSON shape with denser content. JSON only, no preamble.`;
}

export async function generateResume(
  aboutMe: string,
  jobDescription: string,
  companyName: string,
  roleType: RoleType,
  companyIntel?: CompanyIntel,
  options: GenerateResumeOptions = {}
): Promise<TailoredResume> {
  const basePrompt = buildPrompt(aboutMe, jobDescription, companyName, roleType, companyIntel);
  const model = options.model || "sonnet";
  const timeoutMs = options.timeoutMs || 480000;
  const label = `resume:${roleType}`;
  const progress = options.onProgress || (() => {});

  progress("resume:start", `${roleType} (${model})`);
  let parsed = await callAgentForJson(
    basePrompt,
    model,
    timeoutMs,
    options.signal,
    label,
    options.provider
  );
  const firstError = validateResumeFit(parsed, roleType);
  if (firstError) console.log(`[${label}] validation warning: ${firstError}`);

  let resume = assembleResume(parsed, roleType, companyName);
  progress("resume:rendering", roleType);

  // Fit the page: tighten if >1 page; expand if structurally sparse or visually empty.
  // Combined max 2 retries.
  const MAX_FIT_ATTEMPTS = 2;
  const MIN_FILL_RATIO = 0.82; // calibrated from real Tesla resumes (range 0.82-0.96)
  const MIN_PROJECTS = 3;

  function structuralGaps(r: TailoredResume): string[] {
    const gaps: string[] = [];
    if (r.selectedProjects.length < MIN_PROJECTS) {
      gaps.push(`only ${r.selectedProjects.length} projects (need ${MIN_PROJECTS}+)`);
    }
    const hasCoursework = r.selectedEducation.some((e) => Array.isArray(e.honors) && e.honors.length > 0);
    if (!hasCoursework) gaps.push("no coursework line");
    return gaps;
  }

  let finalMetrics: { pages: number; minY: number; fillRatio: number } | null = null;
  let finalGaps: string[] = [];

  for (let attempt = 1; attempt <= MAX_FIT_ATTEMPTS; attempt++) {
    let metrics: { pages: number; minY: number; fillRatio: number };
    try {
      metrics = await renderFill(resume);
    } catch (err) {
      console.log(`[${label}] fill check failed (continuing): ${err instanceof Error ? err.message : err}`);
      break;
    }
    finalMetrics = metrics;
    finalGaps = structuralGaps(resume);

    const tooLong = metrics.pages > 1;
    const tooSparse =
      metrics.pages === 1 && (metrics.fillRatio < MIN_FILL_RATIO || finalGaps.length > 0);
    if (!tooLong && !tooSparse) {
      console.log(
        `[${label}] fit OK (pages=${metrics.pages}, fill=${(metrics.fillRatio * 100).toFixed(0)}%, projects=${resume.selectedProjects.length})`
      );
      break;
    }

    const action = tooLong ? "tighten" : "expand";
    const reason = tooLong
      ? `${metrics.pages} pages`
      : `${Math.round(metrics.fillRatio * 100)}% filled${finalGaps.length > 0 ? `, ${finalGaps.join(", ")}` : ""}`;
    console.log(`[${label}] ${reason} on attempt ${attempt}; ${action}ing...`);
    progress(tooLong ? "resume:tightening" : "resume:expanding", `${roleType} (pass ${attempt}, ${reason})`);

    const prevJson = JSON.stringify(parsed);
    const fitPrompt = tooLong
      ? buildTightenPrompt(basePrompt, prevJson, metrics.pages)
      : buildExpandPrompt(basePrompt, prevJson, metrics.fillRatio);

    try {
      parsed = await callAgentForJson(
        fitPrompt,
        model,
        timeoutMs,
        options.signal,
        `${label}:${action}${attempt}`,
        options.provider
      );
      resume = assembleResume(parsed, roleType, companyName);
    } catch (err) {
      console.log(`[${label}] ${action} attempt ${attempt} failed: ${err instanceof Error ? err.message : err}`);
      break;
    }
  }

  // Final accounting: re-measure after last successful retry, so logs reflect what we ship.
  try {
    const final = await renderFill(resume);
    const gaps = structuralGaps(resume);
    const ok = final.pages === 1 && final.fillRatio >= MIN_FILL_RATIO && gaps.length === 0;
    if (!ok) {
      console.log(
        `[${label}] SHIPPING IMPERFECT: pages=${final.pages}, fill=${(final.fillRatio * 100).toFixed(0)}%${gaps.length > 0 ? `, gaps=${gaps.join(",")}` : ""}`
      );
    }
  } catch {
    // ignore final-render failure; we already have a resume
    void finalMetrics;
    void finalGaps;
  }

  progress("resume:done", roleType);
  return resume;
}
