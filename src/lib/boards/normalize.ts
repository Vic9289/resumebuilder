import type { BoardSource, JobPosting } from "@/types/builder";
import { companyFromToken, htmlToText, clampText } from "@/lib/text";
import { workplaceFrom } from "@/lib/match-jobs";

export function assertBoardToken(token: string): string {
  const value = token.trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$/.test(value)) {
    throw new Error("Board token may only contain letters, numbers, hyphens, and underscores.");
  }
  return value;
}

export function assertExternalId(id: string): string {
  const value = id.trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$/.test(value)) {
    throw new Error("Job id is not in an expected format.");
  }
  return value;
}

export function jobId(source: BoardSource, board: string, externalId: string): string {
  return `${source}:${board}:${externalId}`;
}

export function normalizeGreenhouseJob(board: string, raw: Record<string, unknown>, company?: string): JobPosting {
  const externalId = assertExternalId(String(raw.id ?? ""));
  const location = typeof (raw.location as { name?: string } | undefined)?.name === "string"
    ? (raw.location as { name: string }).name
    : "";
  const departments = Array.isArray(raw.departments)
    ? raw.departments
        .map((item) => (item && typeof item === "object" && "name" in item ? String((item as { name?: string }).name || "") : ""))
        .filter(Boolean)
    : [];
  return {
    id: jobId("greenhouse", board, externalId),
    source: "greenhouse",
    board,
    externalId,
    title: String(raw.title || "Untitled"),
    company: String(raw.company_name || company || companyFromToken(board)),
    location,
    workplace: workplaceFrom(location),
    url: String(raw.absolute_url || `https://boards.greenhouse.io/${board}/jobs/${externalId}`),
    applyUrl: String(raw.absolute_url || `https://boards.greenhouse.io/${board}/jobs/${externalId}`),
    description: clampText(htmlToText(String(raw.content || ""))),
    departments,
    updatedAt: typeof raw.updated_at === "string" ? raw.updated_at : undefined,
  };
}

export function normalizeLeverJob(board: string, raw: Record<string, unknown>): JobPosting {
  const externalId = assertExternalId(String(raw.id ?? ""));
  const categories = (raw.categories || {}) as { location?: string; department?: string; team?: string };
  const location = String(categories.location || "");
  const workplaceType = typeof raw.workplaceType === "string" ? raw.workplaceType : "";
  const departments = [categories.department, categories.team].filter((item): item is string => Boolean(item));
  const hosted = String(raw.hostedUrl || `https://jobs.lever.co/${board}/${externalId}`);
  const apply = String(raw.applyUrl || `${hosted.replace(/\/$/, "")}/apply`);
  const description = htmlToText(
    [raw.descriptionPlain, raw.descriptionBodyPlain, raw.additionalPlain].filter(Boolean).join("\n\n") ||
      String(raw.description || "")
  );
  return {
    id: jobId("lever", board, externalId),
    source: "lever",
    board,
    externalId,
    title: String(raw.text || "Untitled"),
    company: companyFromToken(board),
    location,
    workplace: workplaceFrom(location, { workplaceType }),
    url: hosted,
    applyUrl: apply,
    description: clampText(description),
    departments,
    updatedAt: typeof raw.createdAt === "number" ? new Date(raw.createdAt).toISOString() : undefined,
  };
}

export function normalizeAshbyJob(board: string, raw: Record<string, unknown>): JobPosting {
  const externalId = assertExternalId(String(raw.id ?? ""));
  const location = String(raw.location || "");
  const workplaceType = typeof raw.workplaceType === "string" ? raw.workplaceType : "";
  const description = htmlToText(String(raw.descriptionPlain || raw.descriptionHtml || ""));
  const departments = [raw.department, raw.team].filter((item): item is string => typeof item === "string" && Boolean(item));
  return {
    id: jobId("ashby", board, externalId),
    source: "ashby",
    board,
    externalId,
    title: String(raw.title || "Untitled"),
    company: companyFromToken(board),
    location,
    workplace: workplaceFrom(location, { remote: Boolean(raw.isRemote), workplaceType }),
    url: String(raw.jobUrl || `https://jobs.ashbyhq.com/${board}/${externalId}`),
    applyUrl: String(raw.applyUrl || `https://jobs.ashbyhq.com/${board}/${externalId}/application`),
    description: clampText(description),
    departments,
    updatedAt: typeof raw.publishedAt === "string" ? raw.publishedAt : undefined,
  };
}

export interface ParsedBoardUrl {
  source: BoardSource;
  token: string;
  externalId: string;
}

export function parseBoardJobUrl(input: string): ParsedBoardUrl | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^www\./, "");
  const parts = url.pathname.split("/").filter(Boolean);
  if (host.endsWith("greenhouse.io")) {
    const jobsAt = parts.indexOf("jobs");
    if (jobsAt >= 1 && parts[jobsAt + 1] && /^\d+$/.test(parts[jobsAt + 1])) {
      return { source: "greenhouse", token: parts[jobsAt - 1], externalId: parts[jobsAt + 1] };
    }
    const token = url.searchParams.get("for");
    const id = url.searchParams.get("token") || url.searchParams.get("gh_jid");
    if (token && id && /^\d+$/.test(id)) return { source: "greenhouse", token, externalId: id };
  }
  if (host.endsWith("lever.co") && parts.length >= 2 && parts[1] !== "apply") {
    return { source: "lever", token: parts[0], externalId: parts[1] };
  }
  if (host.endsWith("ashbyhq.com") && parts.length >= 2 && parts[1] !== "application") {
    return { source: "ashby", token: parts[0], externalId: parts[1] };
  }
  return null;
}
