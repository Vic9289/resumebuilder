import { NextRequest, NextResponse } from "next/server";
import { CoverLetterDocument } from "@/components/pdf/cover-letter-document";
import { renderPdfWithRetry } from "@/lib/pdf-render";
import type { CoverLetter } from "@/types/resume";

function safeName(str?: string): string {
  return (str || "cover-letter").replace(/[^a-zA-Z0-9]/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "");
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const coverLetter: CoverLetter = body.coverLetter;

    if (!coverLetter?.paragraphs || coverLetter.paragraphs.length === 0) {
      return NextResponse.json({ error: "Missing cover letter data" }, { status: 400 });
    }

    const roleOrTitle = coverLetter.jobTitle || "cover_letter";
    const filename = `${safeName(roleOrTitle)}_${safeName(coverLetter.companyName)}_cover_letter.pdf`;

    const pdfBuffer = await renderPdfWithRetry(
      <CoverLetterDocument coverLetter={coverLetter} />
    );

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Cover letter PDF generation failed:", error);
    return NextResponse.json({ error: "Failed to generate cover letter PDF" }, { status: 500 });
  }
}
