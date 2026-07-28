import { ApplicationRow } from "@/types/resume";
import { guessRole } from "@/lib/role-guess";

export { guessRole };

const URL_RE = /^https?:\/\/\S+$/i;

function randomId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Heuristic title/company extraction from a raw JD blob.
 * Looks at the first 5 non-empty lines for common patterns. Always returns
 * something (placeholder if nothing matches) — user can edit in the table.
 */
function extractJdMetadata(text: string): { title: string; company: string } {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 5);

  let title = "";
  let company = "";

  for (const line of lines) {
    // "Title at Company"
    const atMatch = line.match(/^(.+?)\s+at\s+(.+?)(?:\s+\(.*\))?$/i);
    if (atMatch && !title && !company) {
      title = atMatch[1].trim();
      company = atMatch[2].trim();
      continue;
    }
    // "Company - Title" or "Title - Company"
    const dashMatch = line.match(/^(.+?)\s*[-–]\s*(.+)$/);
    if (dashMatch && !title) {
      const a = dashMatch[1].trim();
      const b = dashMatch[2].trim();
      // Heuristic: shorter side is more likely the company
      if (a.split(/\s+/).length <= 3) {
        company = company || a;
        title = b;
      } else {
        title = a;
        company = company || b;
      }
      continue;
    }
  }

  if (!title && lines.length > 0) title = lines[0].slice(0, 80);
  if (!company) company = "Unknown";
  return { title: title || "Untitled", company };
}

/**
 * Try to pull "company" from a URL's path for common job boards.
 * Returns "" if it can't make a guess.
 */
function extractCompanyFromUrl(url: string): string {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");

    // greenhouse: boards.greenhouse.io/COMPANY/jobs/123
    if (/greenhouse\.io/.test(host)) {
      const parts = u.pathname.split("/").filter(Boolean);
      if (parts.length > 0) return capitalize(parts[0]);
    }
    // lever: jobs.lever.co/COMPANY/...
    if (/lever\.co/.test(host)) {
      const parts = u.pathname.split("/").filter(Boolean);
      if (parts.length > 0) return capitalize(parts[0]);
    }
    // ashby: jobs.ashbyhq.com/COMPANY/...
    if (/ashbyhq\.com/.test(host)) {
      const parts = u.pathname.split("/").filter(Boolean);
      if (parts.length > 0) return capitalize(parts[0]);
    }
    // company-specific careers domains: careers.COMPANY.com or COMPANY.com/careers
    const hostParts = host.split(".");
    if (hostParts.length >= 2) {
      const main = hostParts[hostParts.length - 2];
      if (!/greenhouse|lever|ashbyhq|workday|myworkdayjobs|smartrecruiters/.test(main)) {
        return capitalize(main);
      }
    }
    return "";
  } catch {
    return "";
  }
}

function capitalize(s: string): string {
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1).replace(/[-_]/g, " ");
}

/**
 * Parse pasted text into application rows.
 *
 * Splits on blank lines: each block is one entry.
 * Block starting with http(s) (single token) → URL row. Otherwise → JD row.
 * Multi-line URL blocks split into one row per URL.
 */
export function parsePaste(raw: string): ApplicationRow[] {
  if (!raw.trim()) return [];

  const blocks = raw.split(/\n\s*\n+/).map((b) => b.trim()).filter(Boolean);
  const rows: ApplicationRow[] = [];
  const now = Date.now();

  for (const block of blocks) {
    const lines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const allUrls = lines.every((l) => URL_RE.test(l));

    if (allUrls) {
      for (const url of lines) {
        rows.push({
          id: randomId(),
          kind: "url",
          source: url,
          title: "(scraping...)",
          company: extractCompanyFromUrl(url) || "(scraping...)",
          role: guessRole(url),
          roleLocked: false,
          status: "pending",
          statusDetail: "",
          resume: null,
          coverLetter: null,
          errors: [],
          applied: false,
          createdAt: now,
        });
      }
    } else {
      const { title, company } = extractJdMetadata(block);
      rows.push({
        id: randomId(),
        kind: "jd",
        source: block,
        title,
        company,
        role: guessRole(block),
        roleLocked: false,
        status: "pending",
        statusDetail: "",
        resume: null,
        coverLetter: null,
        errors: [],
        applied: false,
        createdAt: now,
      });
    }
  }

  return rows;
}
