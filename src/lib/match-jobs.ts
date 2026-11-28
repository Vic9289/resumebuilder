import type { JobPosting, ScoredJob, SearchCriteria, Workplace } from "@/types/builder";
import { tokens } from "@/lib/text";

export function workplaceFrom(
  location: string,
  hints: { remote?: boolean; workplaceType?: string } = {}
): Workplace {
  const type = (hints.workplaceType || "").toLowerCase();
  if (type.includes("hybrid") || /hybrid/i.test(location)) return "hybrid";
  if (type.includes("remote") || hints.remote || /\bremote\b/i.test(location)) return "remote";
  if (type.includes("on")) return "onsite";
  if (location.trim()) return "onsite";
  return "unknown";
}

function titleMatches(title: string, wanted: string): boolean {
  const job = title.toLowerCase();
  const needle = wanted.trim().toLowerCase();
  if (!needle) return false;
  if (job.includes(needle)) return true;
  const words = tokens(needle);
  return words.length > 0 && words.every((word) => job.includes(word));
}

export function matchJobs(jobs: JobPosting[], criteria: SearchCriteria, limit = 30): ScoredJob[] {
  const titles = criteria.titles.map((t) => t.trim()).filter(Boolean);
  const locations = criteria.locations.map((t) => t.trim().toLowerCase()).filter(Boolean);
  const keywords = criteria.keywords.map((t) => t.trim().toLowerCase()).filter(Boolean);
  const scored: ScoredJob[] = [];

  for (const job of jobs) {
    const reasons: string[] = [];
    let score = 0;
    if (titles.length) {
      const hit = titles.find((title) => titleMatches(job.title, title));
      if (!hit) continue;
      score += 5;
      reasons.push(`Title matches ${hit}`);
    } else {
      score += 1;
    }
    if (locations.length) {
      const loc = job.location.toLowerCase();
      const hit = locations.find((item) => loc.includes(item));
      if (!hit) continue;
      score += 2;
      reasons.push(`Location matches ${hit}`);
    }
    if (criteria.remote === "remote" && job.workplace !== "remote" && job.workplace !== "hybrid") continue;
    if (criteria.remote === "onsite" && job.workplace === "remote") continue;
    if (criteria.remote === "remote") reasons.push(job.workplace === "hybrid" ? "Hybrid" : "Remote");
    const hay = `${job.title}\n${job.description}\n${job.departments.join(" ")}`.toLowerCase();
    if (keywords.length) {
      const hits = keywords.filter((keyword) => hay.includes(keyword));
      if (!hits.length) continue;
      score += hits.length * 2;
      reasons.push(`Keywords: ${hits.join(", ")}`);
    }
    scored.push({ job, score, reasons });
  }

  scored.sort((a, b) => b.score - a.score || a.job.title.localeCompare(b.job.title));
  return scored.slice(0, limit);
}
