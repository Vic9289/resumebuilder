import { promises as fs } from "fs";
import * as path from "path";
import * as os from "os";

/**
 * Override the location that appears on every generated resume.
 * Edit this single value to change the location on all future resumes.
 * The baseline PDFs themselves can stay unchanged.
 */
const CANDIDATE_LOCATION = "San Jose, CA";

// The two ground-truth resumes the user maintains. Both are loaded for every
// generation so the model can pull from either depending on the target role.
const BASELINES = {
  swe: {
    label: "SWE Baseline (use for engineering / IC roles)",
    filePath: path.join(os.homedir(), "Downloads", "resume-swe.pdf"),
  },
  pm: {
    label: "PM Baseline (use for product / program manager roles)",
    filePath: path.join(os.homedir(), "Downloads", "resume-pm.pdf"),
  },
} as const;

interface CacheEntry {
  text: string;
  mtimeMs: number;
}

const cache = new Map<string, CacheEntry>();

async function extractPdfTextAndLinks(buffer: Buffer): Promise<string> {
  const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjsLib.GlobalWorkerOptions.workerSrc = path.join(
    process.cwd(),
    "node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"
  );

  const data = new Uint8Array(buffer);
  const doc = await pdfjsLib.getDocument({ data, useSystemFonts: true }).promise;

  const pages: string[] = [];
  const urls = new Set<string>();

  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);

    const content = await page.getTextContent();
    const text = content.items
      .map((item: unknown) => {
        const obj = item as Record<string, unknown>;
        return typeof obj.str === "string" ? obj.str : "";
      })
      .join(" ");
    if (text.trim()) pages.push(text.trim());

    const annots = await page.getAnnotations();
    for (const a of annots as Array<Record<string, unknown>>) {
      const url = typeof a.url === "string" ? a.url : "";
      if (url) urls.add(url);
    }
  }

  let combined = pages.join("\n\n");
  if (urls.size > 0) {
    combined += `\n\nEmbedded links: ${Array.from(urls).join(", ")}`;
  }
  return combined;
}

async function loadOne(filePath: string, label: string): Promise<string> {
  const stat = await fs.stat(filePath).catch((err) => {
    throw new Error(
      `Baseline resume missing at ${filePath}. ${err instanceof Error ? err.message : err}`
    );
  });

  const cached = cache.get(filePath);
  if (cached && cached.mtimeMs === stat.mtimeMs) return cached.text;

  const buffer = await fs.readFile(filePath);
  const text = (await extractPdfTextAndLinks(buffer)).trim();
  if (!text) {
    throw new Error(`Baseline resume at ${filePath} extracted as empty (image-only PDF?)`);
  }

  const wrapped = `## ${label}\n\n${text}`;
  cache.set(filePath, { text: wrapped, mtimeMs: stat.mtimeMs });
  return wrapped;
}

export async function loadBaselineResumes(): Promise<string> {
  const [swe, pm] = await Promise.all([
    loadOne(BASELINES.swe.filePath, BASELINES.swe.label),
    loadOne(BASELINES.pm.filePath, BASELINES.pm.label),
  ]);

  const header = `These are the candidate's two existing baseline resumes. Both are already 1-page, audience-passed, well-written. Use them as the SOURCE OF TRUTH for the candidate's background. Pick the matching baseline as your starting point: SWE for engineering / IC roles, PM for product / program manager roles. Re-tailor (do not rebuild) to the target JD — swap and reframe specific bullets for JD alignment while preserving the candidate's actual work and the conventions both baselines already follow.\n\n## OVERRIDE — CANDIDATE LOCATION\n\nThe candidate's CURRENT location is **${CANDIDATE_LOCATION}**. Use this verbatim for contact.location, regardless of any other location that may appear in the baseline text below.`;

  // Belt-and-suspenders: also do a textual replacement so any baked-in location
  // string in the baseline PDFs gets swapped to the override.
  const swapLocation = (s: string) => s.replace(/San Diego, CA/g, CANDIDATE_LOCATION);

  return `${header}\n\n${swapLocation(swe)}\n\n---\n\n${swapLocation(pm)}`;
}

export function baselinePaths(): { swe: string; pm: string } {
  return { swe: BASELINES.swe.filePath, pm: BASELINES.pm.filePath };
}
