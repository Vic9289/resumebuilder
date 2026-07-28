import * as cheerio from "cheerio";
import { callClaudeWithRetry, fetchPageText, stripMarkdownFences } from "./fetch-utils";
import { cacheGetOrCompute, TTL } from "@/lib/cache";
import { CompanyIntel } from "@/types/resume";

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

const COMPANY_INTEL_SCHEMA = {
  type: "object",
  properties: {
    mission: { type: "string" },
    industry: { type: "string" },
    stage: { type: "string" },
    fundingOrRevenue: { type: "string" },
    currentPriorities: { type: "array", items: { type: "string" } },
    recentNews: { type: "array", items: { type: "string" } },
    techStack: { type: "array", items: { type: "string" } },
    engineeringCulture: { type: "string" },
    companyValues: { type: "array", items: { type: "string" } },
    competitors: { type: "array", items: { type: "string" } },
    differentiators: { type: "array", items: { type: "string" } },
    hiringSignals: { type: "string" },
    financialHealth: { type: "string" },
    rawInsights: { type: "string" },
    sources: { type: "array", items: { type: "string" } },
    confidence: { type: "string", enum: ["high", "medium", "low"] },
  },
  required: [
    "mission",
    "industry",
    "stage",
    "fundingOrRevenue",
    "currentPriorities",
    "recentNews",
    "techStack",
    "engineeringCulture",
    "companyValues",
    "competitors",
    "differentiators",
    "rawInsights",
    "sources",
    "confidence",
  ],
  additionalProperties: false,
};

interface CompanyIntelRaw extends CompanyIntel {
  hiringSignals?: string;
  financialHealth?: string;
}

function guessCompanyDomains(companyName: string, jobUrl: string): string[] {
  const slug = companyName.toLowerCase().replace(/[^a-z0-9]/g, "");
  const candidates = [
    `https://${slug}.com`,
    `https://${slug}.io`,
    `https://www.${slug}.com`,
  ];
  const host = new URL(jobUrl).hostname;
  const jobBoards = [
    "greenhouse.io",
    "lever.co",
    "ashbyhq.com",
    "workday.com",
    "linkedin.com",
    "indeed.com",
    "myworkdayjobs.com",
  ];
  if (!jobBoards.some((jb) => host.includes(jb))) {
    candidates.unshift(`https://${host}`);
  }
  return [...new Set(candidates)];
}

async function searchDDG(query: string): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetch(
      `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`,
      { signal: controller.signal, headers: { "User-Agent": UA, Accept: "text/html" } }
    );
    if (!res.ok) throw new Error(`DDG HTTP ${res.status}`);
    const html = await res.text();
    const $ = cheerio.load(html);
    const results: string[] = [];
    $(".result").each((i, el) => {
      if (i >= 10) return false;
      const title = $(el).find(".result__title").text().trim();
      const snippet = $(el).find(".result__snippet").text().trim();
      if (title || snippet) results.push(`${title}: ${snippet}`);
    });
    return results.join("\n\n") || "";
  } finally {
    clearTimeout(timeout);
  }
}

async function searchReddit(companyName: string): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const query = encodeURIComponent(`"${companyName}" company`);
    const res = await fetch(
      `https://www.reddit.com/search.json?q=${query}&sort=relevance&t=year&limit=10`,
      { signal: controller.signal, headers: { "User-Agent": UA, Accept: "application/json" } }
    );
    if (!res.ok) throw new Error(`Reddit HTTP ${res.status}`);
    const data = await res.json();
    const posts = data?.data?.children || [];
    return (
      posts
        .slice(0, 10)
        .map((p: { data: { title?: string; selftext?: string } }) => {
          const d = p.data;
          return `${d.title || ""}${d.selftext ? ": " + d.selftext.slice(0, 300) : ""}`;
        })
        .filter(Boolean)
        .join("\n\n") || ""
    );
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchCompanyPages(companyName: string, jobUrl: string): Promise<string> {
  const domains = guessCompanyDomains(companyName, jobUrl);
  const pagePaths = ["/about", "/about-us", "/careers"];
  const results: string[] = [];

  for (const domain of domains) {
    for (const path of pagePaths) {
      try {
        const text = await fetchPageText(`${domain}${path}`, 6000);
        if (text && text.length > 50) results.push(`[${domain}${path}]\n${text}`);
      } catch {
        /* skip */
      }
      if (results.length >= 3) break;
    }
    if (results.length >= 3) break;
  }
  return results.join("\n\n---\n\n") || "";
}

async function researchCompanyUncached(
  companyName: string,
  jobUrl: string
): Promise<CompanyIntel> {
  const overallTimeout = new Promise<never>((_, reject) => {
    setTimeout(() => reject(new Error("Company research timed out")), 60000);
  });

  const research = async (): Promise<CompanyIntel> => {
    const [
      techCultureResults,
      newsFinanceResults,
      recruiterHiringResults,
      redditResults,
      websiteResults,
    ] = await Promise.all([
      searchDDG(`"${companyName}" engineering blog tech stack culture`).catch((err) => {
        console.warn(`DDG tech search failed for ${companyName}:`, err.message);
        return "";
      }),
      searchDDG(`"${companyName}" 2024 2025 earnings revenue layoffs stock price news`).catch((err) => {
        console.warn(`DDG news search failed for ${companyName}:`, err.message);
        return "";
      }),
      searchDDG(`"${companyName}" recruiter hiring interview what they look for priorities`).catch((err) => {
        console.warn(`DDG recruiter search failed for ${companyName}:`, err.message);
        return "";
      }),
      searchReddit(companyName).catch((err) => {
        console.warn(`Reddit search failed for ${companyName}:`, err.message);
        return "";
      }),
      fetchCompanyPages(companyName, jobUrl).catch((err) => {
        console.warn(`Company page fetch failed for ${companyName}:`, err.message);
        return "";
      }),
    ]);

    const sourceSummary = `## Engineering Culture & Tech Stack Search
${techCultureResults || "No results"}

## Financial Health, News, Earnings, Layoffs
${newsFinanceResults || "No results"}

## Recruiter Signals & Hiring Priorities
${recruiterHiringResults || "No results"}

## Reddit Employee Discussions
${redditResults || "No results"}

## Company Website
${websiteResults || "No results"}`;

    const synthesisPrompt = `You are an elite company research analyst preparing intelligence for a job applicant at "${companyName}". Your job is to give them EVERY possible edge.

Analyze ALL of the following scraped data. Supplement with your own knowledge of ${companyName} where the scraped data is thin.

${sourceSummary}

THINK DEEPLY about what this data means for a job applicant:
- If the stock is down or there were layoffs, the company values EFFICIENCY and DOING MORE WITH LESS. Frame it.
- If they just raised funding or earnings are up, they're SCALING and want people who can BUILD FAST.
- If recruiters mention specific things they look for, those become the #1 priority.
- If their engineering blog mentions specific tools/practices, those should be in the resume's skills.
- If they have a strong culture/values page, the resume summary should subtly echo those values.
- If they recently launched a product or made an acquisition, connecting experience to that is gold.

Return ONLY valid JSON matching the schema. Fields:
- mission: what the company does, in one sharp sentence
- industry: their market
- stage: startup/growth/public/enterprise
- fundingOrRevenue: latest financial data
- currentPriorities: what they are investing in RIGHT NOW
- recentNews: most impactful recent events
- techStack: confirmed technologies
- engineeringCulture: how they build
- companyValues: stated or implied values
- competitors: main competitors
- differentiators: what makes them unique
- hiringSignals: what they specifically look for in candidates
- financialHealth: growing/stable/cutting and what it means
- rawInsights: 3-4 paragraph strategic brief for the applicant
- sources: list of data sources
- confidence: high | medium | low`;

    const raw = await callClaudeWithRetry(synthesisPrompt, {
      model: "haiku",
      timeoutMs: 90000,
      label: "company-intel",
    });
    let parsed: CompanyIntelRaw;
    try {
      parsed = JSON.parse(stripMarkdownFences(raw)) as CompanyIntelRaw;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`Failed to parse company intel for ${companyName}: ${msg}. Raw: ${raw.slice(0, 200)}`);
    }

    const extras: string[] = [];
    if (parsed.hiringSignals) extras.push(`Hiring Signals: ${parsed.hiringSignals}`);
    if (parsed.financialHealth) extras.push(`Financial Health: ${parsed.financialHealth}`);
    if (extras.length > 0 && parsed.rawInsights) {
      parsed.rawInsights = parsed.rawInsights + "\n\n" + extras.join("\n");
    }

    parsed.mission = parsed.mission || "";
    parsed.industry = parsed.industry || "";
    parsed.stage = parsed.stage || "";
    parsed.fundingOrRevenue = parsed.fundingOrRevenue || "";
    parsed.engineeringCulture = parsed.engineeringCulture || "";
    parsed.rawInsights = parsed.rawInsights || "";
    parsed.confidence = parsed.confidence || "low";
    parsed.currentPriorities = Array.isArray(parsed.currentPriorities) ? parsed.currentPriorities : [];
    parsed.recentNews = Array.isArray(parsed.recentNews) ? parsed.recentNews : [];
    parsed.techStack = Array.isArray(parsed.techStack) ? parsed.techStack : [];
    parsed.companyValues = Array.isArray(parsed.companyValues) ? parsed.companyValues : [];
    parsed.competitors = Array.isArray(parsed.competitors) ? parsed.competitors : [];
    parsed.differentiators = Array.isArray(parsed.differentiators) ? parsed.differentiators : [];
    parsed.sources = Array.isArray(parsed.sources) ? parsed.sources : [];

    return parsed;
  };

  return Promise.race([research(), overallTimeout]);
}

export async function researchCompany(
  companyName: string,
  jobUrl: string
): Promise<CompanyIntel> {
  const cacheKey = companyName.toLowerCase().trim();
  return cacheGetOrCompute("company-intel", cacheKey, TTL.ONE_DAY, () =>
    researchCompanyUncached(companyName, jobUrl)
  );
}
