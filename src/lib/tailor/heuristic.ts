import type { Experience, Project, SkillCategory } from "@/types/resume";
import type { Profile } from "@/types/builder";
import { profileToText } from "@/lib/profile";
import { topKeywords } from "@/lib/text";

export interface TailorResult {
  profile: Profile;
  provider: "heuristic" | "openai";
  keywords: string[];
  coverLetter: string | null;
  notes: string[];
}

function scoreText(text: string, keys: string[]): number {
  const hay = text.toLowerCase();
  let score = 0;
  for (const key of keys) {
    if (hay.includes(key)) score += 1;
  }
  return score;
}

function reorder<T>(items: T[], score: (item: T) => number): T[] {
  return items
    .map((item, index) => ({ item, index, score: score(item) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((row) => row.item);
}

function experienceBlob(exp: Experience): string {
  return [exp.company, exp.title, exp.location, ...(exp.technologies || []), ...exp.bullets].join(" ");
}

function retargetSummary(profile: Profile, job: { title: string; company: string }, keys: string[]): string {
  const recent = profile.experiences[0];
  const skillHits = profile.skills
    .flatMap((group) => group.items)
    .filter((item) => keys.some((key) => item.toLowerCase().includes(key)))
    .slice(0, 6);
  const factual = recent
    ? `Recent work includes ${recent.title} at ${recent.company}.`
    : "";
  const tools = skillHits.length ? ` Relevant skills: ${skillHits.join(", ")}.` : "";
  const lead = `Targeting the ${job.title} role at ${job.company}.`;
  const base = profile.summary.trim();
  return [lead, base, factual, tools].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
}

function coverLetter(profile: Profile, job: { title: string; company: string }, experiences: Experience[]): string {
  const name = profile.contact.fullName.trim() || "Hello";
  const first = experiences[0];
  const second = experiences[1];
  const p1 = `${name} is applying for ${job.title} at ${job.company}. ${profile.summary.trim()}`.trim();
  const bits = [first, second]
    .filter(Boolean)
    .map((exp) => {
      const bullet = exp!.bullets[0];
      return bullet
        ? `At ${exp!.company}, as ${exp!.title}: ${bullet}`
        : `At ${exp!.company}, as ${exp!.title}.`;
    });
  const p2 = bits.join(" ");
  const p3 = `This version only rearranges experience already on the profile. It does not add employers, dates, or metrics.`;
  return [p1, p2, p3].filter(Boolean).join("\n\n");
}

export function tailorHeuristically(
  profile: Profile,
  job: { title: string; company: string; description: string },
  includeCoverLetter: boolean
): TailorResult {
  const next: Profile = structuredClone(profile);
  const keys = topKeywords(`${job.title}\n${job.description}`, 30);
  next.experiences = reorder(next.experiences, (exp) => scoreText(experienceBlob(exp), keys)).map((exp) => ({
    ...exp,
    bullets: reorder(exp.bullets, (bullet) => scoreText(bullet, keys)),
  }));
  next.projects = reorder(next.projects, (project: Project) =>
    scoreText([project.name, project.description, ...(project.technologies || []), ...project.bullets].join(" "), keys)
  );
  next.skills = next.skills.map((group: SkillCategory) => ({
    ...group,
    items: reorder(group.items, (item) => scoreText(item, keys)),
  }));
  next.summary = retargetSummary(next, job, keys);
  const profileKeys = new Set(topKeywords(profileToText(profile), 80));
  const overlap = keys.filter((key) => profileKeys.has(key)).slice(0, 8);
  return {
    profile: next,
    provider: "heuristic",
    keywords: overlap,
    coverLetter: includeCoverLetter ? coverLetter(next, job, next.experiences) : null,
    notes: [
      "Tailored locally without an LLM. Experience and bullets were reordered by overlap with the posting. No employers, dates, or metrics were invented.",
    ],
  };
}
