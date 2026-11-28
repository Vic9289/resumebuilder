"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ResumePaper } from "@/components/builder/resume-paper";
import type { JobPosting, ResumeVersion } from "@/types/builder";

export function TailorPage() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [coverLetter, setCoverLetter] = useState(true);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState<ResumeVersion | null>(null);
  const [posting, setPosting] = useState<JobPosting | null>(null);

  async function generate() {
    setBusy(true);
    try {
      const res = await fetch("/api/tailor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, coverLetter }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Tailoring failed");
      setVersion(data.version);
      setPosting(data.posting);
      toast.success(data.version.provider === "openai" ? "Tailored with OpenAI" : "Tailored locally");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Tailoring failed");
    } finally {
      setBusy(false);
    }
  }

  async function exportPdf() {
    if (!version) return;
    const res = await fetch("/api/export", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ profile: version.profile, template: version.template }),
    });
    if (!res.ok) {
      toast.error("Export failed");
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${version.label.replace(/[^a-zA-Z0-9]+/g, "_")}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function queue() {
    if (!posting || !version) return;
    const res = await fetch("/api/applications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ job: posting, versionId: version.id, coverLetter }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Could not queue");
      return;
    }
    toast.success("Added to the review queue");
    router.push("/applications");
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-6 py-8">
      <div>
        <h1 className="text-xl font-medium tracking-tight">Tailor to a job</h1>
        <p className="mt-1 max-w-2xl text-sm text-foreground/60">
          Paste a Greenhouse, Lever, or Ashby link, or the job description. Without an API key this reorders your real experience around the posting. It does not invent employers or metrics.
        </p>
      </div>
      <textarea
        className="min-h-40 w-full rounded-xl border border-border/70 bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring/30"
        placeholder="https://boards.greenhouse.io/stripe/jobs/123 or a pasted description"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm text-foreground/70">
          <input type="checkbox" checked={coverLetter} onChange={(e) => setCoverLetter(e.target.checked)} />
          Cover letter
        </label>
        <Button type="button" size="sm" disabled={busy || !text.trim()} onClick={generate}>{busy ? "Working…" : "Generate"}</Button>
      </div>
      {version ? (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <div className="space-y-3 text-sm">
            <p className="text-foreground/70">{version.notes?.[0]}</p>
            {version.keywords?.length ? <p>Overlap: {version.keywords.join(", ")}</p> : null}
            <div className="flex gap-2">
              <Button type="button" size="sm" variant="outline" onClick={exportPdf}>Export PDF</Button>
              {posting ? <Button type="button" size="sm" onClick={queue}>Queue application</Button> : null}
            </div>
            {version.coverLetter ? (
              <div className="whitespace-pre-wrap rounded-xl border border-border/60 p-4 text-[13px] leading-relaxed">{version.coverLetter}</div>
            ) : null}
          </div>
          <div className="rounded-xl bg-neutral-100 p-4">
            <div className="bg-white px-8 py-8 shadow-sm">
              <ResumePaper profile={version.profile} template={version.template} />
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
