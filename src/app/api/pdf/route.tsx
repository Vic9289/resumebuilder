import { NextRequest, NextResponse } from "next/server";
import { ResumeDocument } from "@/components/pdf/resume-document";
import { renderPdfWithRetry } from "@/lib/pdf-render";
import type { TailoredResume } from "@/types/resume";

function safeName(str?: string): string {
  return (str || "resume").replace(/[^a-zA-Z0-9]/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "");
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const resume: TailoredResume = body.resume;

    if (!resume?.contact) {
      return NextResponse.json({ error: "Missing resume data" }, { status: 400 });
    }
    if (!resume.contact.fullName?.trim()) {
      return NextResponse.json({ error: "Missing contact.fullName" }, { status: 400 });
    }
    if (!resume.selectedExperiences || resume.selectedExperiences.length === 0) {
      return NextResponse.json({ error: "Missing experience entries" }, { status: 400 });
    }

    // Use job title if available, fall back to role type. e.g. "SoftwareEngineerI_Cisco.pdf"
    const roleOrTitle = resume.jobTitle || resume.roleType;
    const filename = `${safeName(roleOrTitle)}_${safeName(resume.companyName)}.pdf`;

    const pdfBuffer = await renderPdfWithRetry(
      <ResumeDocument resume={resume} />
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
    console.error("PDF generation failed:", error);
    return NextResponse.json({ error: "Failed to generate PDF" }, { status: 500 });
  }
}
