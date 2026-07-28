import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "fs";
import * as os from "os";
import * as path from "path";
import { randomBytes } from "crypto";
import { callClaudeWithRetry } from "@/lib/scrape/fetch-utils";

const MAX_FILE_SIZE = 10 * 1024 * 1024;

async function extractTextFromPdf(buffer: Buffer): Promise<string> {
  const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const pathMod = await import("path");

  pdfjsLib.GlobalWorkerOptions.workerSrc = pathMod.join(
    process.cwd(),
    "node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"
  );

  const data = new Uint8Array(buffer);
  const doc = await pdfjsLib.getDocument({ data, useSystemFonts: true }).promise;

  const pages: string[] = [];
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
  }

  return pages.join("\n\n");
}

async function sweepOldOcrDirs(): Promise<void> {
  try {
    const entries = await fs.readdir(os.tmpdir());
    const now = Date.now();
    const ONE_HOUR = 60 * 60 * 1000;
    await Promise.all(
      entries
        .filter((e) => e.startsWith("resumebuilder-ocr-"))
        .map(async (e) => {
          const full = path.join(os.tmpdir(), e);
          try {
            const stat = await fs.stat(full);
            if (now - stat.mtimeMs > ONE_HOUR) {
              await fs.rm(full, { recursive: true, force: true });
            }
          } catch {}
        })
    );
  } catch {}
}

async function extractTextFromImage(buffer: Buffer, filename: string): Promise<string> {
  await sweepOldOcrDirs();
  const ext = filename.split(".").pop()?.toLowerCase() || "png";
  const safeExt = ext === "jpeg" ? "jpg" : ext;
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "resumebuilder-ocr-"));
  const tmpFile = path.join(tmpDir, `${randomBytes(6).toString("hex")}.${safeExt}`);

  try {
    await fs.writeFile(tmpFile, buffer);

    const prompt = `Use the Read tool to open the image at ${tmpFile}. Extract ALL text content exactly as it appears in the image. Return only the raw extracted text, no commentary, no markdown fences, no preamble.`;

    const text = await callClaudeWithRetry(prompt, {
      model: "haiku",
      timeoutMs: 90000,
      allowedTools: ["Read"],
      addDirs: [tmpDir],
    });

    return text.trim();
  } finally {
    try {
      await fs.rm(tmpDir, { recursive: true, force: true });
    } catch {
      // cleanup failure is non-fatal
    }
  }
}

async function extractText(file: File): Promise<string> {
  const buffer = Buffer.from(await file.arrayBuffer());
  const name = file.name.toLowerCase();

  if (name.endsWith(".txt")) {
    return buffer.toString("utf-8");
  }

  if (name.endsWith(".docx")) {
    const mammoth = await import("mammoth");
    const result = await mammoth.extractRawText({ buffer });
    if (!result.value || result.value.trim().length === 0) {
      throw new Error("DOCX file appears empty or could not be read");
    }
    return result.value;
  }

  if (name.endsWith(".pdf")) {
    const text = await extractTextFromPdf(buffer);
    if (!text.trim()) {
      throw new Error("PDF appears empty or is image-only (scanned). Try uploading as an image instead.");
    }
    return text;
  }

  if (/\.(png|jpe?g)$/.test(name)) {
    return extractTextFromImage(buffer, name);
  }

  throw new Error(`Unsupported file type: ${name}`);
}

export async function POST(req: NextRequest) {
  try {
    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return NextResponse.json({ error: "Expected multipart form data with files" }, { status: 400 });
    }
    const files = formData.getAll("files") as File[];

    if (!files || files.length === 0) {
      return NextResponse.json({ error: "No files provided" }, { status: 400 });
    }

    const results = await Promise.all(
      files.map(async (file) => {
        try {
          if (file.size > MAX_FILE_SIZE) return { text: "", error: `${file.name}: too large` };
          if (!/\.(pdf|png|jpe?g|docx|txt)$/i.test(file.name)) return { text: "", error: `${file.name}: unsupported type` };
          const text = await extractText(file);
          return { text, error: null };
        } catch (err) {
          return { text: "", error: `${file.name}: ${err instanceof Error ? err.message : "failed"}` };
        }
      })
    );

    const text = results.map((r) => r.text).filter(Boolean).join("\n\n");
    const warnings = results.map((r) => r.error).filter(Boolean);

    if (!text && warnings.length > 0) {
      return NextResponse.json({ error: "Failed to extract text", details: warnings }, { status: 500 });
    }

    return NextResponse.json({ text, ...(warnings.length > 0 && { warnings }) });
  } catch (err) {
    console.error("Parse-files error:", err);
    return NextResponse.json({ error: "Failed to parse files" }, { status: 500 });
  }
}
