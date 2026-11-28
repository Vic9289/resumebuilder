import { linesFromItems, parseResumeText, type TextItem } from "@/lib/import/parse-resume-text";
import type { Profile } from "@/types/builder";

export async function extractPdfText(buffer: Buffer): Promise<string> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const pathMod = await import("path");
  pdfjs.GlobalWorkerOptions.workerSrc = pathMod.join(
    process.cwd(),
    "node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"
  );
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer), useSystemFonts: true }).promise;
  const lines: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const items: TextItem[] = [];
    for (const item of content.items) {
      const row = item as { str?: string; transform?: number[]; width?: number };
      if (!row.str || !row.transform) continue;
      items.push({
        str: row.str,
        x: row.transform[4] || 0,
        y: row.transform[5] || 0,
        width: row.width || 0,
      });
    }
    lines.push(...linesFromItems(items));
  }
  return lines.join("\n");
}

export async function importResumeBuffer(
  filename: string,
  buffer: Buffer
): Promise<{ profile: Profile; warnings: string[] }> {
  const name = filename.toLowerCase();
  let text = "";
  if (name.endsWith(".pdf")) text = await extractPdfText(buffer);
  else if (name.endsWith(".docx")) {
    const mammoth = await import("mammoth");
    const result = await mammoth.extractRawText({ buffer });
    text = result.value || "";
  } else if (name.endsWith(".txt")) text = buffer.toString("utf8");
  else throw new Error("Upload a PDF, DOCX, or TXT resume.");
  if (!text.trim()) throw new Error("No text found in that file.");
  return parseResumeText(text);
}
