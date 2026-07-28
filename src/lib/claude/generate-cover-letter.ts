import { RoleType, CoverLetter, CompanyIntel } from "@/types/resume";
import { callAgentWithRetry, stripMarkdownFences } from "@/lib/scrape/fetch-utils";
import { AgentProvider } from "@/lib/agents";

const COVER_LETTER_SCHEMA = {
  type: "object",
  properties: {
    contactName: { type: "string" },
    paragraphs: {
      type: "array",
      items: { type: "string" },
      minItems: 3,
      maxItems: 4,
    },
    candidateName: { type: "string" },
  },
  required: ["contactName", "paragraphs", "candidateName"],
  additionalProperties: false,
};

interface CoverLetterJson {
  contactName?: string;
  paragraphs?: string[];
  candidateName?: string;
}

function buildCoverLetterSystemPromptBody(aboutMe: string, roleType: RoleType): string {
  return `You are a professional cover letter writer. You write cover letters that sound like they were written by a real, competent human professional, not by AI.

---

## Candidate Background

This is the ONLY source of truth. Do not invent or assume anything not present here.

${aboutMe}

Role Type: ${roleType}

---

CRITICAL WRITING RULES — VIOLATIONS WILL BE REJECTED:
1. NEVER use em dashes. Use commas, periods, or semicolons instead.
2. NEVER use these AI-telltale words/phrases: "leverage", "utilize", "delve", "tapestry", "landscape", "paradigm", "I'm thrilled", "I'm excited to apply", "I was thrilled to see", "synergy", "cutting-edge", "innovative solutions", "drive impactful results", "passionate about making a difference", "I believe I would be a great fit", "I am confident that", "honed my skills", "diverse range of", "in today's fast-paced", "ever-evolving", "spearheading", "fostering", "cultivating", "unique blend", "well-positioned", "aligns perfectly", "deep understanding", "keen interest".
3. Write like a real human professional. Direct. Specific. No fluff.
4. Use concrete examples from the candidate's background, not generic claims.
5. Each paragraph must contain at least one SPECIFIC detail from the candidate's experience.
6. Opening paragraph: State what role you're applying for and ONE compelling reason why (specific, not generic).
7. Middle paragraphs: Connect 2-3 specific achievements/experiences to the job requirements. Use numbers.
8. Closing paragraph: Brief, direct. Express interest in discussing further. No groveling.
9. Total length: 250-350 words. No more.
10. Tone: Professional but human. Like a confident peer, not a supplicant.
11. Do NOT start any sentence with "With" followed by a description of experience (e.g., "With X years of experience..."). This is a cliche pattern.
12. Do NOT use the phrase "I am writing to" in the opening. Just state the role and your reason directly.
13. Every claim must be grounded in the candidate's actual background. Never fabricate.

Return ONLY valid JSON matching the schema:
- contactName: hiring manager's name if in JD, otherwise "Hiring Manager"
- paragraphs: 3-4 paragraphs of the cover letter body
- candidateName: the candidate's full name`;
}

function buildCoverLetterUserPrompt(
  jobDescription: string,
  companyName: string,
  companyIntel?: CompanyIntel
): string {
  const companyIntelSection =
    companyIntel && companyIntel.rawInsights
      ? `

## Company Intelligence

${companyIntel.mission ? `What they do: ${companyIntel.mission}` : ""}
${companyIntel.fundingOrRevenue ? `Financial: ${companyIntel.fundingOrRevenue}` : ""}
${companyIntel.currentPriorities.length > 0 ? `Current priorities: ${companyIntel.currentPriorities.join(", ")}` : ""}
${companyIntel.recentNews.length > 0 ? `Recent events: ${companyIntel.recentNews.join("; ")}` : ""}
${companyIntel.companyValues.length > 0 ? `Values: ${companyIntel.companyValues.join(", ")}` : ""}

Strategic context:
${companyIntel.rawInsights}

Reference one specific recent event or initiative by name. Connect your experience to their current priorities. Integrate, don't list.`
      : "";

  return `Generate the cover letter JSON now.

Target position:
Company: ${companyName || "Not specified"}

Job description:
${jobDescription}${companyIntelSection}`;
}

function buildCoverLetterPrompt(
  aboutMe: string,
  jobDescription: string,
  companyName: string,
  roleType: RoleType,
  companyIntel?: CompanyIntel
): string {
  const companyIntelSection =
    companyIntel && companyIntel.rawInsights
      ? `
---

## Company Intelligence (USE THIS TO MAKE THE LETTER FEEL GENUINELY RESEARCHED)

${companyIntel.mission ? `What they do: ${companyIntel.mission}` : ""}
${companyIntel.fundingOrRevenue ? `Financial: ${companyIntel.fundingOrRevenue}` : ""}
${companyIntel.currentPriorities.length > 0 ? `What they're focused on: ${companyIntel.currentPriorities.join(", ")}` : ""}
${companyIntel.recentNews.length > 0 ? `Recent events: ${companyIntel.recentNews.join("; ")}` : ""}
${companyIntel.companyValues.length > 0 ? `Values: ${companyIntel.companyValues.join(", ")}` : ""}
${companyIntel.differentiators.length > 0 ? `What makes them different: ${companyIntel.differentiators.join(", ")}` : ""}

Strategic context:
${companyIntel.rawInsights}

HOW TO USE THIS IN THE COVER LETTER:
- Reference ONE specific recent company event, product, or initiative by name. This proves you researched them.
- Connect your experience to their CURRENT priorities, not just the generic JD.
- If they value something specific (speed, reliability, collaboration), reflect that in how you describe your work.
- If they're growing, show you can build fast. If they're tightening, show you deliver high impact efficiently.
- Do NOT list these facts. Integrate them naturally, like a peer who follows the company.

`
      : "";

  return `You are a professional cover letter writer. You write cover letters that sound like they were written by a real, competent human professional, not by AI.

---

## Candidate Information

Extract all relevant details from the following raw text. This is the ONLY source of truth. Do not invent or assume anything not present here.

${aboutMe}

---

## Target Position

Company: ${companyName || "Not specified"}
Role Type: ${roleType}

Job Description:
${jobDescription}
${companyIntelSection}
---

CRITICAL WRITING RULES - VIOLATIONS WILL BE REJECTED:
1. NEVER use em dashes (\u2014). Use commas, periods, or semicolons instead.
2. NEVER use these AI-telltale words/phrases:
   - "leverage", "utilize", "delve", "tapestry", "landscape", "paradigm"
   - "I'm thrilled", "I'm excited to apply", "I was thrilled to see"
   - "synergy", "cutting-edge", "innovative solutions"
   - "drive impactful results", "passionate about making a difference"
   - "I believe I would be a great fit", "I am confident that"
   - "honed my skills", "diverse range of"
   - "in today's fast-paced", "ever-evolving"
   - "spearheading", "fostering", "cultivating"
   - "unique blend", "well-positioned", "aligns perfectly"
   - "deep understanding", "keen interest"
3. Write like a real human professional. Direct. Specific. No fluff.
4. Use concrete examples from the candidate's background, not generic claims.
5. Each paragraph must contain at least one SPECIFIC detail from the candidate's experience.
6. Opening paragraph: State what role you're applying for and ONE compelling reason why (specific, not generic).
7. Middle paragraphs: Connect 2-3 specific achievements/experiences to the job requirements. Use numbers.
8. Closing paragraph: Brief, direct. Express interest in discussing further. No groveling.
9. Total length: 250-350 words. No more.
10. Tone: Professional but human. Like a confident peer, not a supplicant.
11. Do NOT start any sentence with "With" followed by a description of experience (e.g., "With X years of experience..."). This is a cliche pattern.
12. Do NOT use the phrase "I am writing to" in the opening. Just state the role and your reason directly.
13. Every claim must be grounded in the candidate's actual background. Never fabricate.

---

## Required Output

Return ONLY valid JSON matching the schema. Fields:
- contactName: the hiring manager's name if mentioned in the JD, otherwise "Hiring Manager"
- paragraphs: 3 or 4 paragraphs of the cover letter body
- candidateName: the candidate's full name from their info`;
}

interface GenerateCoverLetterOptions {
  provider?: AgentProvider;
  model?: "haiku" | "sonnet" | "opus";
  signal?: AbortSignal;
  timeoutMs?: number;
}

export async function generateCoverLetter(
  aboutMe: string,
  jobDescription: string,
  companyName: string,
  roleType: RoleType,
  jobTitle: string,
  companyIntel?: CompanyIntel,
  options: GenerateCoverLetterOptions = {}
): Promise<CoverLetter> {
  const prompt = buildCoverLetterPrompt(aboutMe, jobDescription, companyName, roleType, companyIntel);

  const raw = await callAgentWithRetry(prompt, {
    provider: options.provider,
    model: options.model || "sonnet",
    timeoutMs: options.timeoutMs || 240000,
    signal: options.signal,
    label: `cover-letter:${roleType}`,
  });

  const cleaned = stripMarkdownFences(raw);
  let parsed: CoverLetterJson;
  try {
    parsed = JSON.parse(cleaned) as CoverLetterJson;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `[cover-letter:${roleType}] failed to parse JSON: ${msg}. Raw (first 400 chars): ${raw.slice(0, 400)}`
    );
  }

  const paragraphs = Array.isArray(parsed.paragraphs) ? parsed.paragraphs : [];

  return {
    roleType,
    companyName: companyName || "Unknown",
    jobTitle: jobTitle || "",
    contactName: parsed.contactName || "Hiring Manager",
    paragraphs,
    candidateName: parsed.candidateName || "",
  };
}
