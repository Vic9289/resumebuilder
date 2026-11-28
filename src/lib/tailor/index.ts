import type { Profile } from "@/types/builder";
import { openAiConfig } from "@/lib/llm";
import { clampText } from "@/lib/text";
import { tailorHeuristically, type TailorResult } from "@/lib/tailor/heuristic";

interface OpenAiTailor {
  summary?: string;
  experienceIds?: string[];
  bullets?: Record<string, string[]>;
  coverLetter?: string;
}

function sameIds(left: string[], right: string[]): boolean {
  if (left.length !== right.length) return false;
  const a = [...left].sort();
  const b = [...right].sort();
  return a.every((id, index) => id === b[index]);
}

function applyOpenAi(profile: Profile, parsed: OpenAiTailor, includeCoverLetter: boolean): TailorResult | null {
  const ids = profile.experiences.map((exp) => exp.id);
  if (!parsed.experienceIds || !sameIds(parsed.experienceIds, ids)) return null;
  const next = structuredClone(profile);
  const byId = new Map(next.experiences.map((exp) => [exp.id, exp]));
  next.experiences = parsed.experienceIds.map((id) => {
    const exp = byId.get(id)!;
    const bullets = parsed.bullets?.[id];
    return bullets && bullets.length ? { ...exp, bullets: bullets.map((b) => b.trim()).filter(Boolean) } : exp;
  });
  if (parsed.summary?.trim()) next.summary = parsed.summary.trim();
  return {
    profile: next,
    provider: "openai",
    keywords: [],
    coverLetter: includeCoverLetter ? (parsed.coverLetter || "").trim() || null : null,
    notes: ["Tailored with OpenAI. Employers and dates were kept. Review the wording before you apply."],
  };
}

async function completeOpenAi(prompt: string): Promise<string | null> {
  const config = openAiConfig();
  if (!config) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const res = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${config.key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: config.model,
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You tailor resumes using only facts in the profile. Never invent employers, titles, dates, or metrics. Return JSON only.",
          },
          { role: "user", content: prompt },
        ],
      }),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    return body.choices?.[0]?.message?.content || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function tailorProfile(
  profile: Profile,
  job: { title: string; company: string; description: string },
  includeCoverLetter: boolean
): Promise<TailorResult> {
  const fallback = () => tailorHeuristically(profile, job, includeCoverLetter);
  if (!openAiConfig()) return fallback();
  const prompt = [
    `Job title: ${job.title}`,
    `Company: ${job.company}`,
    `Job description:\n${clampText(job.description, 8000)}`,
    `Profile JSON:\n${JSON.stringify(profile)}`,
    `Return JSON with keys summary (string), experienceIds (array containing every experience id exactly once, most relevant first), bullets (object mapping experience id to rewritten bullet strings based only on the original bullets), and coverLetter (string, 3 short paragraphs, or empty).`,
  ].join("\n\n");
  const raw = await completeOpenAi(prompt);
  if (!raw) {
    const result = fallback();
    result.notes.unshift("OpenAI was configured but the request failed. Used local keyword matching instead.");
    return result;
  }
  try {
    const parsed = JSON.parse(raw) as OpenAiTailor;
    const applied = applyOpenAi(profile, parsed, includeCoverLetter);
    if (!applied) {
      const result = fallback();
      result.notes.unshift("OpenAI returned a resume that did not preserve every role. Used local keyword matching instead.");
      return result;
    }
    const local = fallback();
    applied.keywords = local.keywords;
    return applied;
  } catch {
    const result = fallback();
    result.notes.unshift("OpenAI returned invalid JSON. Used local keyword matching instead.");
    return result;
  }
}
