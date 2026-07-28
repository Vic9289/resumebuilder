"use client";

import { TailoredResume, CoverLetter, ROLE_LABELS, JobResult } from "@/types/resume";
import { SECTION_ORDER, SectionKey } from "@/constants/role-config";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useState } from "react";

export type { JobResult };

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

async function fetchPdf(resume: TailoredResume): Promise<Blob> {
  const res = await fetch("/api/pdf", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ resume }),
  });
  if (!res.ok) throw new Error("PDF generation failed");
  return res.blob();
}

async function fetchCoverLetterPdf(coverLetter: CoverLetter): Promise<Blob> {
  const res = await fetch("/api/cover-letter-pdf", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ coverLetter }),
  });
  if (!res.ok) throw new Error("Cover letter PDF generation failed");
  return res.blob();
}

function safeName(str: string) {
  return (str || "resume").replace(/[^a-zA-Z0-9]/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "");
}

function pdfFilename(resume: TailoredResume) {
  const roleOrTitle = resume.jobTitle || resume.roleType;
  return `${safeName(roleOrTitle)}_${safeName(resume.companyName)}.pdf`;
}

function coverLetterPdfFilename(coverLetter: CoverLetter) {
  const roleOrTitle = coverLetter.jobTitle || "cover_letter";
  return `${safeName(roleOrTitle)}_${safeName(coverLetter.companyName)}_cover_letter.pdf`;
}

function ResumePreview({ resume }: { resume: TailoredResume }) {
  const [downloading, setDownloading] = useState(false);
  const sections = SECTION_ORDER[resume.roleType];

  async function handleDownload() {
    setDownloading(true);
    try {
      const blob = await fetchPdf(resume);
      downloadBlob(blob, pdfFilename(resume));
    } catch {
      toast.error("Failed to generate PDF");
    } finally {
      setDownloading(false);
    }
  }

  const renderSection = (key: SectionKey) => {
    switch (key) {
      case "summary":
        return resume.summary ? (
          <div key={key}>
            <h3 className="section-head">Professional Summary</h3>
            <p className="text-[11px] leading-relaxed">{resume.summary}</p>
          </div>
        ) : null;
      case "experience":
        return resume.selectedExperiences.length > 0 ? (
          <div key={key}>
            <h3 className="section-head">Experience</h3>
            <div className="space-y-2.5">
              {resume.selectedExperiences.map((exp, i) => (
                <div key={i}>
                  <div className="flex justify-between text-[11px]">
                    <span className="font-semibold">{exp.title}</span>
                    <span className="text-gray-500 text-[10px]">{exp.startDate} - {exp.endDate || "Present"}</span>
                  </div>
                  <div className="text-[10px] italic text-gray-500">{exp.company}{exp.location ? ` | ${exp.location}` : ""}</div>
                  <ul className="mt-0.5">
                    {exp.bullets.map((b, j) => (
                      <li key={j} className="text-[10.5px] pl-3 relative leading-snug"><span className="absolute left-0">•</span>{b}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        ) : null;
      case "skills": {
        const s = resume.skills;
        const has = s.technical.length > 0 || s.product.length > 0 || s.soft.length > 0;
        return has ? (
          <div key={key}>
            <h3 className="section-head">Skills</h3>
            <div className="space-y-0.5 text-[10.5px]">
              {s.technical.length > 0 && <p><b>Technical:</b> {s.technical.join("  |  ")}</p>}
              {s.product.length > 0 && <p><b>Product:</b> {s.product.join("  |  ")}</p>}
              {s.soft.length > 0 && <p><b>Core:</b> {s.soft.join("  |  ")}</p>}
            </div>
          </div>
        ) : null;
      }
      case "projects":
        return resume.selectedProjects.length > 0 ? (
          <div key={key}>
            <h3 className="section-head">Projects</h3>
            <div className="space-y-1.5">
              {resume.selectedProjects.map((p, i) => (
                <div key={i}>
                  <span className="font-semibold text-[11px]">{p.name}</span>
                  {p.technologies.length > 0 && <span className="text-[10px] text-gray-500"> | {p.technologies.join(", ")}</span>}
                  {p.url && <div className="text-[9px] text-gray-400">{p.url}</div>}
                  <ul>
                    {p.bullets.map((b, j) => (
                      <li key={j} className="text-[10.5px] pl-3 relative leading-snug"><span className="absolute left-0">•</span>{b}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        ) : null;
      case "education":
        return resume.selectedEducation.length > 0 ? (
          <div key={key}>
            <h3 className="section-head">Education</h3>
            {resume.selectedEducation.map((edu, i) => (
              <div key={i}>
                <div className="flex justify-between text-[11px]">
                  <span className="font-semibold">{edu.degree}</span>
                  <span className="text-gray-500 text-[10px]">{edu.graduationDate}</span>
                </div>
                <div className="text-[10px] italic text-gray-500">{edu.institution}{edu.location ? ` | ${edu.location}` : ""}</div>
                {edu.gpa && <div className="text-[10px]">GPA: {edu.gpa}</div>}
              </div>
            ))}
          </div>
        ) : null;
      case "certifications":
        return resume.certifications.length > 0 ? (
          <div key={key}>
            <h3 className="section-head">Certifications</h3>
            <p className="text-[10.5px]">{resume.certifications.join(", ")}</p>
          </div>
        ) : null;
      default:
        return null;
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-muted-foreground/70 uppercase tracking-widest">
          {ROLE_LABELS[resume.roleType]}
        </span>
        <Button variant="outline" size="xs" onClick={handleDownload} disabled={downloading}>
          {downloading ? "..." : "PDF"}
        </Button>
      </div>
      <div className="border border-border/60 rounded-2xl p-6 bg-white text-black space-y-3 max-h-[500px] overflow-y-auto shadow-sm">
        <div className="text-center">
          <div className="text-sm font-semibold">{resume.contact.fullName}</div>
          <div className="text-[9px] text-gray-500">
            {[resume.contact.email, resume.contact.phone, resume.contact.location, resume.contact.linkedinUrl, resume.contact.githubUrl].filter(Boolean).join(" | ")}
          </div>
        </div>
        {sections.map(renderSection)}
      </div>
    </div>
  );
}

// ── Cover letter preview ──────────────────────────────────────────

function CoverLetterPreview({ coverLetter }: { coverLetter: CoverLetter }) {
  const [downloading, setDownloading] = useState(false);

  async function handleDownload() {
    setDownloading(true);
    try {
      const blob = await fetchCoverLetterPdf(coverLetter);
      downloadBlob(blob, coverLetterPdfFilename(coverLetter));
    } catch {
      toast.error("Failed to generate cover letter PDF");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-muted-foreground/70 uppercase tracking-widest">
          Cover Letter
        </span>
        <Button variant="outline" size="xs" onClick={handleDownload} disabled={downloading}>
          {downloading ? "..." : "PDF"}
        </Button>
      </div>
      <div className="border border-border/60 rounded-2xl p-6 bg-white text-black space-y-3 max-h-[500px] overflow-y-auto shadow-sm">
        <p className="text-[11px] text-gray-500">Dear {coverLetter.contactName},</p>
        {coverLetter.paragraphs.map((p, i) => (
          <p key={i} className="text-[11px] leading-relaxed">{p}</p>
        ))}
        <div className="pt-2">
          <p className="text-[11px]">Sincerely,</p>
          <p className="text-[11px] font-semibold">{coverLetter.candidateName}</p>
        </div>
      </div>
    </div>
  );
}

// ── Job group (1 job → N resumes + cover letter) ─────────────────

function JobGroup({ job, index }: { job: JobResult; index: number }) {
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [showScraped, setShowScraped] = useState(false);
  const totalPdfs = job.resumes.length + (job.coverLetter ? 1 : 0);
  const hasErrors = job.errors.length > 0;
  const hasScrapedData = !!(job.scrapedJD || job.companyIntel);

  async function handleDownloadAll() {
    setDownloadingAll(true);
    try {
      for (const resume of job.resumes) {
        const blob = await fetchPdf(resume);
        downloadBlob(blob, pdfFilename(resume));
      }
      if (job.coverLetter) {
        const blob = await fetchCoverLetterPdf(job.coverLetter);
        downloadBlob(blob, coverLetterPdfFilename(job.coverLetter));
      }
    } catch {
      toast.error("Failed to download");
    } finally {
      setDownloadingAll(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold">
            {job.companyName || `Job ${index + 1}`}
            {job.jobTitle ? ` - ${job.jobTitle}` : ""}
          </h3>
          <div className="flex items-center gap-3 mt-0.5">
            {job.url && (
              <p className="text-xs text-muted-foreground/60 truncate max-w-sm">{job.url}</p>
            )}
            {hasScrapedData && (
              <button
                type="button"
                onClick={() => setShowScraped(!showScraped)}
                className="text-[11px] font-medium text-primary hover:underline underline-offset-2 shrink-0"
              >
                {showScraped ? "Hide scraped data" : "View scraped data"}
              </button>
            )}
          </div>
        </div>
        {totalPdfs > 0 && (
          <Button variant="outline" size="xs" onClick={handleDownloadAll} disabled={downloadingAll}>
            {downloadingAll ? "..." : `All ${totalPdfs} PDFs`}
          </Button>
        )}
      </div>

      {/* Errors */}
      {hasErrors && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 space-y-1">
          {job.errors.map((err, i) => (
            <p key={i} className="text-xs text-destructive">{err}</p>
          ))}
        </div>
      )}

      {/* Scraped data (expandable) */}
      {showScraped && (
        <div className="rounded-xl border border-border/60 bg-muted/20 p-4 space-y-4 text-xs max-h-[500px] overflow-y-auto">
          {job.scrapedJD && (
            <div>
              <p className="font-semibold text-muted-foreground mb-1">Scraped Job Description</p>
              <p className="text-muted-foreground whitespace-pre-wrap leading-relaxed">{job.scrapedJD.slice(0, 3000)}{job.scrapedJD.length > 3000 ? "..." : ""}</p>
            </div>
          )}
          {job.companyIntel && (
            <div>
              <p className="font-semibold text-muted-foreground mb-1">Company Intelligence</p>
              <div className="space-y-1 text-muted-foreground">
                {job.companyIntel.mission && <p><b>Mission:</b> {job.companyIntel.mission}</p>}
                {job.companyIntel.industry && <p><b>Industry:</b> {job.companyIntel.industry} | <b>Stage:</b> {job.companyIntel.stage}</p>}
                {job.companyIntel.fundingOrRevenue && <p><b>Financial:</b> {job.companyIntel.fundingOrRevenue}</p>}
                {job.companyIntel.currentPriorities.length > 0 && <p><b>Priorities:</b> {job.companyIntel.currentPriorities.join(", ")}</p>}
                {job.companyIntel.techStack.length > 0 && <p><b>Tech Stack:</b> {job.companyIntel.techStack.join(", ")}</p>}
                {job.companyIntel.engineeringCulture && <p><b>Eng Culture:</b> {job.companyIntel.engineeringCulture}</p>}
                {job.companyIntel.recentNews.length > 0 && <p><b>Recent News:</b> {job.companyIntel.recentNews.join("; ")}</p>}
                {job.companyIntel.companyValues.length > 0 && <p><b>Values:</b> {job.companyIntel.companyValues.join(", ")}</p>}
                {job.companyIntel.rawInsights && (
                  <div className="mt-2 pt-2 border-t border-border/40">
                    <p className="font-semibold mb-1">Strategic Brief</p>
                    <p className="whitespace-pre-wrap leading-relaxed">{job.companyIntel.rawInsights}</p>
                  </div>
                )}
                <p className="text-muted-foreground/50 mt-1">Confidence: {job.companyIntel.confidence}</p>
              </div>
            </div>
          )}
          {!job.scrapedJD && !job.companyIntel && (
            <p className="text-muted-foreground">No scraped data available for this job.</p>
          )}
        </div>
      )}

      {/* Resumes */}
      {job.resumes.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {job.resumes.map((r) => (
            <ResumePreview key={r.roleType} resume={r} />
          ))}
        </div>
      )}

      {/* Cover letter */}
      {job.coverLetter && (
        <CoverLetterPreview coverLetter={job.coverLetter} />
      )}
    </div>
  );
}

// ── All results ────────────────────────────────────────────────────

export function AllResults({ jobResults }: { jobResults: JobResult[] }) {
  const [downloadingAll, setDownloadingAll] = useState(false);
  const allResumes = jobResults.flatMap((j) => j.resumes);

  async function handleDownloadAll() {
    setDownloadingAll(true);
    try {
      for (const resume of allResumes) {
        const blob = await fetchPdf(resume);
        downloadBlob(blob, pdfFilename(resume));
      }
      for (const job of jobResults) {
        if (job.coverLetter) {
          const blob = await fetchCoverLetterPdf(job.coverLetter);
          downloadBlob(blob, coverLetterPdfFilename(job.coverLetter));
        }
      }
      toast.success("All PDFs downloaded");
    } catch {
      toast.error("Failed to download some PDFs");
    } finally {
      setDownloadingAll(false);
    }
  }

  return (
    <div className="space-y-10">
      <div className="flex items-center justify-between">
        <span className="text-sm text-muted-foreground">
          {allResumes.length} resumes across {jobResults.length} {jobResults.length === 1 ? "job" : "jobs"}
        </span>
        {allResumes.length > 3 && (
          <Button variant="outline" size="sm" onClick={handleDownloadAll} disabled={downloadingAll}>
            {downloadingAll ? "Downloading..." : "Download all"}
          </Button>
        )}
      </div>
      {jobResults.map((job, i) => (
        <JobGroup key={job.url || i} job={job} index={i} />
      ))}
    </div>
  );
}
