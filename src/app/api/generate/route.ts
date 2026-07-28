import { NextRequest, NextResponse } from "next/server";
import { RoleType, TailoredResume, CoverLetter, JobResult, ROLE_LABELS } from "@/types/resume";
import { generateResume } from "@/lib/claude/generate-resume";
import { generateCoverLetter } from "@/lib/claude/generate-cover-letter";
import { extractJobs, ScrapedJob } from "@/lib/scrape/extract-job";
import { loadBaselineResumes } from "@/lib/baseline-resumes";
import { guessRole } from "@/lib/role-guess";
import { AgentProvider, isAgentProvider, resolveProvider } from "@/lib/agents";

interface UrlEntry {
  url: string;
  role: RoleType;
}

/** Mixed entry (URL or raw JD), used by the table-UI batch flow. */
interface EntryInput {
  id: string;
  kind: "url" | "jd";
  source: string;
  role: RoleType;
  /** If true, the user manually set the role and the server must NOT override it after scraping. */
  roleLocked?: boolean;
  title?: string;
  company?: string;
}

function buildGenericJobDescription(role: RoleType): string {
  const label = ROLE_LABELS[role];
  return `General-purpose ${label} position at a top technology company. No specific posting.

This resume should demonstrate mastery of the core skills and responsibilities expected of a senior ${label}, with concrete numeric impact and clean technical framing. Target the common expectations for this role across the industry. Pull ATS keywords from the role-specific guidance. Emphasize ownership, measurable outcomes, and breadth within the role's typical scope. Do not tailor to a specific company, product, or team - write a strong, general-purpose version that would clear an ATS screen and read well to a senior hiring manager at any top company hiring for this role.`;
}

interface GenerateJobOptions {
  skipCoverLetter?: boolean;
  signal?: AbortSignal;
  provider?: AgentProvider;
  model?: "haiku" | "sonnet" | "opus";
  timeoutMs?: number;
  onProgress?: (event: string, detail?: string) => void;
}

async function generateForJob(
  aboutMe: string,
  job: ScrapedJob,
  role: RoleType,
  options: GenerateJobOptions = {}
): Promise<JobResult> {
  const progress = options.onProgress || (() => {});
  const jobKey = job.url || job.companyName || job.jobTitle || "job";

  const resumePromise = (async () => {
    try {
      const resume = await generateResume(
        aboutMe,
        job.jobDescription,
        job.companyName,
        role,
        job.companyIntel,
        {
          provider: options.provider,
          model: options.model,
          signal: options.signal,
          timeoutMs: options.timeoutMs,
          onProgress: (event, detail) => progress(event, `${jobKey} :: ${detail || ""}`),
        }
      );
      resume.jobTitle = job.jobTitle;
      return { resume, error: null as string | null };
    } catch (err) {
      return {
        resume: null,
        error: `${role}: ${err instanceof Error ? err.message : "Unknown error"}`,
      };
    }
  })();

  const coverLetterPromise: Promise<{ coverLetter: CoverLetter | null; error: string | null }> = options.skipCoverLetter
    ? Promise.resolve({ coverLetter: null, error: null })
    : (async () => {
        progress("cover:start", jobKey);
        try {
          const coverLetter = await generateCoverLetter(
            aboutMe,
            job.jobDescription,
            job.companyName,
            role,
            job.jobTitle,
            job.companyIntel,
            { provider: options.provider, model: options.model, signal: options.signal }
          );
          progress("cover:done", jobKey);
          return { coverLetter, error: null };
        } catch (err) {
          return {
            coverLetter: null,
            error: `cover-letter: ${err instanceof Error ? err.message : "Unknown error"}`,
          };
        }
      })();

  const [resumeResult, coverLetterResult] = await Promise.all([resumePromise, coverLetterPromise]);

  const errors: string[] = [];
  if (resumeResult.error) errors.push(resumeResult.error);
  if (coverLetterResult.error) errors.push(coverLetterResult.error);

  progress("job:done", jobKey);
  return {
    url: job.url,
    companyName: job.companyName,
    jobTitle: job.jobTitle,
    resumes: resumeResult.resume ? [resumeResult.resume as TailoredResume] : [],
    coverLetter: coverLetterResult.coverLetter,
    errors,
    scrapedJD: job.jobDescription,
    companyIntel: job.companyIntel || null,
  };
}

function sseLine(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

export async function POST(req: NextRequest) {
  const reqStartedAt = Date.now();
  const signal = req.signal;
  const log = (msg: string) => {
    const elapsed = Math.round((Date.now() - reqStartedAt) / 1000);
    console.log(`[generate +${elapsed}s] ${msg}`);
  };

  signal.addEventListener("abort", () => log("client aborted request"), { once: true });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const {
    aboutMe: aboutMeInput,
    urlEntries,
    entries,
    jobDescription,
    companyName,
    selectedRoles,
    generalMode,
    provider: providerInput,
    model,
    enableCoverLetter,
    timeoutMs,
  } = body as {
    aboutMe?: string;
    urlEntries?: UrlEntry[];
    entries?: EntryInput[];
    jobDescription?: string;
    companyName?: string;
    selectedRoles?: RoleType[];
    generalMode?: boolean;
    provider?: string;
    model?: "haiku" | "sonnet" | "opus";
    enableCoverLetter?: boolean;
    timeoutMs?: number;
  };

  // Falls back to the AGENT_PROVIDER env var, then "claude". Both providers run
  // on their subscription login, never on an API key.
  const provider = resolveProvider(isAgentProvider(providerInput) ? providerInput : undefined);
  log(`provider=${provider}`);

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const encoder = new TextEncoder();
      const send = (event: string, data: unknown) => {
        try {
          controller.enqueue(encoder.encode(sseLine(event, data)));
        } catch {
          // controller may be closed if client disconnected
        }
      };
      const elapsed = () => Math.round((Date.now() - reqStartedAt) / 1000);
      const progress = (type: string, detail?: string) => {
        send("progress", { type, detail: detail || "", elapsed: elapsed() });
      };

      try {
        let aboutMe = (aboutMeInput || "").trim();
        if (!aboutMe) {
          progress("baselines:loading");
          aboutMe = await loadBaselineResumes();
          progress("baselines:loaded", `${aboutMe.length} chars`);
          log(`auto-loaded baseline resumes (${aboutMe.length} chars)`);
        }

        let jobResults: JobResult[] = [];
        let scrapeErrors: Array<{ url: string; error: string }> = [];

        // Table-UI mixed entries mode (preferred): URLs + raw JDs in one batch.
        // Emits per-entry events keyed by entryId so the client can route them.
        if (entries && entries.length > 0) {
          progress("mode", `entries (${entries.length})`);

          const urlEntries2 = entries.filter((e) => e.kind === "url");
          const jdEntries = entries.filter((e) => e.kind === "jd");

          // Scrape URL entries; pair scrape results back to entry ids.
          const entryById = new Map(entries.map((e) => [e.id, e]));
          const jobs: Array<{ entryId: string; role: RoleType; job: ScrapedJob }> = [];

          if (urlEntries2.length > 0) {
            for (const e of urlEntries2) {
              send("progress", { type: "entry:scraping", entryId: e.id, detail: e.source.slice(0, 60), elapsed: elapsed() });
            }
            const urls = urlEntries2.map((e) => e.source);
            const scraped = await extractJobs(urls);
            scrapeErrors = scraped.errors;

            // Match each scraped job back to its entry by URL (preserve original order).
            // Re-derive role from the scraped title + JD UNLESS the user locked it manually.
            for (const job of scraped.jobs) {
              const entry = urlEntries2.find((e) => e.source === job.url);
              if (!entry) continue;
              const finalRole = entry.roleLocked
                ? entry.role
                : guessRole(`${job.jobTitle || ""} ${job.companyName || ""} ${job.jobDescription.slice(0, 500)}`);
              jobs.push({ entryId: entry.id, role: finalRole, job });
              send("progress", {
                type: "entry:scraped",
                entryId: entry.id,
                role: finalRole,
                detail: `${job.companyName || ""} :: ${job.jobTitle || ""}`,
                elapsed: elapsed(),
              });
            }
            for (const se of scrapeErrors) {
              const entry = urlEntries2.find((e) => e.source === se.url);
              if (entry) {
                send("progress", { type: "entry:error", entryId: entry.id, detail: `Scrape failed: ${se.error}`, elapsed: elapsed() });
              }
            }
          }

          for (const e of jdEntries) {
            jobs.push({
              entryId: e.id,
              role: e.role,
              job: {
                url: "",
                companyName: e.company || "",
                jobTitle: e.title || "",
                jobDescription: e.source,
              },
            });
          }

          const results = await Promise.all(
            jobs.map(({ entryId, role, job }) =>
              (async () => {
                const entryProgress = (type: string, detail?: string) => {
                  send("progress", { type, entryId, detail: detail || "", elapsed: elapsed() });
                };
                const result = await generateForJob(aboutMe, job, role, {
                  signal,
                  provider,
                  model,
                  timeoutMs,
                  skipCoverLetter: !enableCoverLetter,
                  onProgress: entryProgress,
                });
                send("entry:done", { entryId, result });
                return { entryId, result };
              })()
            )
          );

          jobResults = results.map((r) => r.result);

          // Emit error events for failed/blank scrapes that never reached generate.
          for (const entry of entryById.values()) {
            if (!jobs.some((j) => j.entryId === entry.id) && !scrapeErrors.some((se) => se.url === entry.source)) {
              send("progress", { type: "entry:error", entryId: entry.id, detail: "No job context", elapsed: elapsed() });
            }
          }
        }
        // General-purpose
        else if (generalMode && selectedRoles && selectedRoles.length > 0) {
          progress("mode", `general (${selectedRoles.length} role)`);
          jobResults = await Promise.all(
            selectedRoles.map(async (role) => {
              const job: ScrapedJob = {
                url: "",
                companyName: "",
                jobTitle: ROLE_LABELS[role],
                jobDescription: buildGenericJobDescription(role),
              };
              return generateForJob(aboutMe, job, role, {
                skipCoverLetter: true,
                signal,
                provider,
                model: "sonnet",
                onProgress: progress,
              });
            })
          );
        }
        // URL mode
        else if (urlEntries && urlEntries.length > 0) {
          progress("mode", `urls (${urlEntries.length})`);
          progress("scrape:start", `${urlEntries.length} url(s)`);
          const urls = urlEntries.map((e) => e.url);
          const scraped = await extractJobs(urls);
          scrapeErrors = scraped.errors;
          progress("scrape:done", `${scraped.jobs.length} ok, ${scrapeErrors.length} failed`);

          if (scraped.jobs.length === 0) {
            send("error", { error: "Failed to scrape all URLs", scrapeErrors });
            controller.close();
            return;
          }

          jobResults = await Promise.all(
            scraped.jobs.map((job) => {
              const entry = urlEntries.find((e) => e.url === job.url);
              const role = entry?.role || "software-engineer";
              return generateForJob(aboutMe, job, role, {
                signal,
                provider,
                model,
                timeoutMs,
                skipCoverLetter: !enableCoverLetter,
                onProgress: progress,
              });
            })
          );
        }
        // Manual JD
        else if (jobDescription) {
          progress("mode", "manual");
          const role = selectedRoles?.[0] || "software-engineer";
          const job: ScrapedJob = {
            url: "",
            companyName: companyName || "",
            jobTitle: "",
            jobDescription,
          };
          const result = await generateForJob(aboutMe, job, role, {
            signal,
            provider,
            model,
            skipCoverLetter: !enableCoverLetter,
            timeoutMs,
            onProgress: progress,
          });
          jobResults = [result];
        } else {
          send("error", { error: "Provide either urlEntries or jobDescription" });
          controller.close();
          return;
        }

        progress("done", `${jobResults.length} job(s) in ${elapsed()}s`);
        send("result", { jobResults, scrapeErrors });
        controller.close();
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unknown error";
        log(`FAILED: ${message}`);
        send("error", { error: message });
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
