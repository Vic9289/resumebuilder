import * as path from "path";

export interface PdfFillMetrics {
  pages: number;
  /** PDF y-coordinate (origin bottom-left) of the lowest text item on page 1.
   * Letter page height is 792pt. minY=50 means content reaches bottom; minY=300 means content ends in upper third. */
  minY: number;
  /** Convenience: fraction of vertical space used (0..1). 1 = page fully used. */
  fillRatio: number;
}

const LETTER_PAGE_HEIGHT = 792;

export async function countPdfPages(buffer: Buffer): Promise<number> {
  return (await analyzePdfFill(buffer)).pages;
}

export async function analyzePdfFill(buffer: Buffer): Promise<PdfFillMetrics> {
  const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjsLib.GlobalWorkerOptions.workerSrc = path.join(
    process.cwd(),
    "node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"
  );

  const data = new Uint8Array(buffer);
  const doc = await pdfjsLib.getDocument({ data, useSystemFonts: true }).promise;
  const pages = doc.numPages;

  // Sample page 1 for the lowest text item y-coordinate.
  const page1 = await doc.getPage(1);
  const content = await page1.getTextContent();
  let minY = LETTER_PAGE_HEIGHT;
  for (const item of content.items as Array<{ transform?: number[]; str?: string }>) {
    if (!item.transform || !item.str || !item.str.trim()) continue;
    const y = item.transform[5];
    if (typeof y === "number" && y < minY) minY = y;
  }

  // Assume ~40pt bottom margin baseline; fillRatio = (used height) / (max usable height)
  const maxUsable = LETTER_PAGE_HEIGHT - 80; // 40pt top + 40pt bottom margin allowance
  const used = LETTER_PAGE_HEIGHT - minY - 40;
  const fillRatio = Math.max(0, Math.min(1, used / maxUsable));

  return { pages, minY, fillRatio };
}
