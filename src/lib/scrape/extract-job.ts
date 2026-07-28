import { callClaudeWithRetry, fetchPageText, stripMarkdownFences } from "./fetch-utils";
import { researchCompany } from "./company-intel";
import { cacheGetOrCompute, TTL } from "@/lib/cache";
import { CompanyIntel } from "@/types/resume";

export interface ScrapedJob {
  url: string;
  companyName: string;
  jobTitle: string;
  jobDescription: string;
  companyIntel?: CompanyIntel;
}

interface ExtractedJobJson {
  companyName: string;
  jobTitle: string;
  jobDescription: string;
}

const EXTRACT_JOB_SCHEMA = {
  type: "object",
  properties: {
    companyName: { type: "string" },
    jobTitle: { type: "string" },
    jobDescription: { type: "string" },
  },
  required: ["companyName", "jobTitle", "jobDescription"],
  additionalProperties: false,
};

function extractInfoFromUrl(url: string): { company: string; title: string } {
  try {
    const u = new URL(url);
    const host = u.hostname.replace("www.", "");

    const pathParts = u.pathname.split("/").filter(Boolean);
    let company = "";

    if (host.includes("greenhouse.io") && pathParts.length >= 1) {
      company = pathParts[0];
    } else if (host.includes("lever.co") && pathParts.length >= 1) {
      company = pathParts[0];
    } else {
      company = host.split(".")[0];
      if (company === "careers" || company === "jobs") {
        company = host.split(".").length > 2 ? host.split(".")[1] : host.split(".")[0];
      }
    }

    let title = "";
    for (const part of pathParts) {
      if (part.match(/[A-Z].*-.*[A-Z]/) || part.match(/software|engineer|manager|designer|developer/i)) {
        title = part.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
        break;
      }
    }

    return {
      company: company.charAt(0).toUpperCase() + company.slice(1),
      title,
    };
  } catch {
    return { company: "", title: "" };
  }
}

async function fetchPageTextCached(url: string): Promise<string> {
  return cacheGetOrCompute("page-text", url, TTL.SIX_HOURS, () => fetchPageText(url));
}

async function extractJobUncached(url: string): Promise<ScrapedJob> {
  let pageText: string;

  try {
    pageText = await fetchPageTextCached(url);
  } catch (fetchErr) {
    const urlInfo = extractInfoFromUrl(url);
    if (!urlInfo.company && !urlInfo.title) {
      throw fetchErr;
    }

    return {
      url,
      companyName: urlInfo.company,
      jobTitle: urlInfo.title,
      jobDescription: `Job posting at ${urlInfo.company}${urlInfo.title ? ` for ${urlInfo.title}` : ""}. Full description could not be scraped from the URL. The page may require JavaScript rendering or authentication.`,
    };
  }

  if (pageText.length < 100) {
    const urlInfo = extractInfoFromUrl(url);
    return {
      url,
      companyName: urlInfo.company,
      jobTitle: urlInfo.title,
      jobDescription: `Job posting at ${urlInfo.company || "unknown company"}${urlInfo.title ? ` for ${urlInfo.title}` : ""}. Page content was too short to extract - likely JavaScript-rendered.`,
    };
  }

  const prompt = `Extract the job posting info from this webpage text. Return ONLY valid JSON matching this exact structure, no markdown fences, no preamble:

{"companyName": "string", "jobTitle": "string", "jobDescription": "string (full description including responsibilities, requirements, qualifications)"}

Webpage URL: ${url}
Webpage text:
${pageText}`;

  const raw = await callClaudeWithRetry(prompt, {
    model: "haiku",
    timeoutMs: 90000,
    label: `extract-job`,
  });

  let json: ExtractedJobJson;
  try {
    json = JSON.parse(stripMarkdownFences(raw));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Failed to parse job extract for ${url}: ${msg}. Raw: ${raw.slice(0, 200)}`);
  }

  if (!json.jobDescription) {
    throw new Error(`No job description extracted from ${url}`);
  }

  return {
    url,
    companyName: json.companyName || "",
    jobTitle: json.jobTitle || "",
    jobDescription: json.jobDescription,
  };
}

export async function extractJob(url: string): Promise<ScrapedJob> {
  return cacheGetOrCompute("extracted-job", url, TTL.SIX_HOURS, () => extractJobUncached(url));
}

export async function extractJobs(
  urls: string[]
): Promise<{ jobs: ScrapedJob[]; errors: { url: string; error: string }[] }> {
  const intelCache = new Map<string, Promise<CompanyIntel | null>>();

  const results = await Promise.all(
    urls.map(async (url) => {
      try {
        const job = await extractJob(url);

        const key = job.companyName.toLowerCase().trim();
        if (key && !intelCache.has(key)) {
          intelCache.set(
            key,
            researchCompany(job.companyName, url).catch((err) => {
              console.warn(`Company intel failed for ${job.companyName}:`, err instanceof Error ? err.message : err);
              return null;
            })
          );
        }

        if (key && intelCache.has(key)) {
          try {
            const intel = await intelCache.get(key)!;
            if (intel) job.companyIntel = intel;
          } catch {
            // proceed without intel
          }
        }

        return { job, error: null };
      } catch (err) {
        return {
          job: null,
          error: { url, error: err instanceof Error ? err.message : "Unknown error" },
        };
      }
    })
  );

  return {
    jobs: results.filter((r): r is { job: ScrapedJob; error: null } => r.job !== null).map((r) => r.job),
    errors: results.filter((r): r is { job: null; error: { url: string; error: string } } => r.error !== null).map((r) => r.error),
  };
}
