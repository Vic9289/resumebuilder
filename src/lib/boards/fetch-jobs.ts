import type { JobPosting, ScoredJob, SearchCriteria } from "@/types/builder";
import { matchJobs } from "@/lib/match-jobs";
import { htmlToText, clampText } from "@/lib/text";
import {
  assertBoardToken,
  assertExternalId,
  normalizeAshbyJob,
  normalizeGreenhouseJob,
  normalizeLeverJob,
  parseBoardJobUrl,
} from "@/lib/boards/normalize";
import { load } from "cheerio";

const UA = "ResumeBuilder/0.1 (personal job search; public board APIs)";

async function getJson(url: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json", "User-Agent": UA },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchGreenhouse(token: string): Promise<JobPosting[]> {
  const board = assertBoardToken(token);
  const data = (await getJson(`https://boards-api.greenhouse.io/v1/boards/${board}/jobs?content=true`)) as {
    jobs?: Record<string, unknown>[];
  };
  return (data.jobs || []).map((job) => normalizeGreenhouseJob(board, job));
}

export async function fetchLever(token: string): Promise<JobPosting[]> {
  const board = assertBoardToken(token);
  const data = (await getJson(`https://api.lever.co/v0/postings/${board}?mode=json`)) as Record<string, unknown>[];
  if (!Array.isArray(data)) throw new Error("Unexpected Lever response");
  return data.map((job) => normalizeLeverJob(board, job));
}

export async function fetchAshby(token: string): Promise<JobPosting[]> {
  const board = assertBoardToken(token);
  const data = (await getJson(`https://api.ashbyhq.com/posting-api/job-board/${board}`)) as {
    jobs?: Record<string, unknown>[];
  };
  return (data.jobs || []).map((job) => normalizeAshbyJob(board, job));
}

export async function fetchGreenhouseJob(token: string, id: string): Promise<JobPosting> {
  const board = assertBoardToken(token);
  const externalId = assertExternalId(id);
  const data = (await getJson(
    `https://boards-api.greenhouse.io/v1/boards/${board}/jobs/${externalId}?questions=true`
  )) as Record<string, unknown>;
  return normalizeGreenhouseJob(board, data);
}

export async function searchJobs(criteria: SearchCriteria): Promise<{ jobs: ScoredJob[]; errors: { board: string; message: string }[] }> {
  const errors: { board: string; message: string }[] = [];
  const lists = await Promise.all(
    criteria.boards.map(async (board) => {
      const label = `${board.source}:${board.token}`;
      try {
        if (board.source === "greenhouse") return await fetchGreenhouse(board.token);
        if (board.source === "lever") return await fetchLever(board.token);
        return await fetchAshby(board.token);
      } catch (err) {
        errors.push({ board: label, message: err instanceof Error ? err.message : "Request failed" });
        return [];
      }
    })
  );
  const seen = new Set<string>();
  const jobs = lists.flat().filter((job) => (seen.has(job.id) ? false : (seen.add(job.id), true)));
  return { jobs: matchJobs(jobs, criteria), errors };
}

export async function fetchJobFromUrl(url: string): Promise<{ posting: JobPosting | null; title: string; company: string; description: string }> {
  const parsed = parseBoardJobUrl(url);
  if (parsed?.source === "greenhouse") {
    const posting = await fetchGreenhouseJob(parsed.token, parsed.externalId);
    return { posting, title: posting.title, company: posting.company, description: posting.description };
  }
  if (parsed?.source === "lever") {
    const jobs = await fetchLever(parsed.token);
    const posting = jobs.find((job) => job.externalId === parsed.externalId) || null;
    if (!posting) throw new Error("That Lever job was not on the public board.");
    return { posting, title: posting.title, company: posting.company, description: posting.description };
  }
  if (parsed?.source === "ashby") {
    const jobs = await fetchAshby(parsed.token);
    const posting = jobs.find((job) => job.externalId === parsed.externalId) || null;
    if (!posting) throw new Error("That Ashby job was not on the public board.");
    return { posting, title: posting.title, company: posting.company, description: posting.description };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(url, { signal: controller.signal, headers: { "User-Agent": UA, Accept: "text/html" } });
    if (!res.ok) throw new Error(`Could not fetch that page (HTTP ${res.status}).`);
    const html = await res.text();
    const $ = load(html);
    $("script, style, noscript").remove();
    const title = $("title").first().text().replace(/\s+/g, " ").trim() || "Untitled role";
    const company = new URL(url).hostname.replace(/^www\./, "").split(".")[0];
    const description = clampText(htmlToText($("body").text() || $.root().text()));
    return { posting: null, title, company, description };
  } finally {
    clearTimeout(timer);
  }
}
