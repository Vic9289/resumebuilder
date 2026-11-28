"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ApplicationRecord, LlmStatus } from "@/types/builder";

export function ApplicationsPage() {
  const [apps, setApps] = useState<ApplicationRecord[]>([]);
  const [autoApply, setAutoApply] = useState(false);
  const [liveApply, setLiveApply] = useState(false);
  const [llm, setLlm] = useState<LlmStatus | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function reload() {
    const res = await fetch("/api/applications");
    const data = await res.json();
    setApps(data.applications || []);
    setAutoApply(Boolean(data.autoApply));
    setLiveApply(Boolean(data.liveApply));
    setLlm(data.llm || null);
    setSelected((current) => current || data.applications?.[0]?.id || null);
  }

  useEffect(() => {
    reload().catch(() => toast.error("Could not load applications"));
  }, []);

  const current = apps.find((app) => app.id === selected) || null;

  async function toggleAuto(next: boolean) {
    setAutoApply(next);
    await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ autoApply: next }),
    });
  }

  async function act(action: string, answers?: { id: string; answer: string }[]) {
    if (!current) return;
    const res = await fetch(`/api/applications/${current.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, answers }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Update failed");
      return;
    }
    setApps((rows) => rows.map((row) => (row.id === data.application.id ? data.application : row)));
  }

  async function submit(dryRun: boolean) {
    if (!current) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/applications/${current.id}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dryRun }),
      });
      const data = await res.json();
      if (data.application) setApps((rows) => rows.map((row) => (row.id === data.application.id ? data.application : row)));
      if (!res.ok) toast.error(data.error || "Submit failed");
      else toast.success(dryRun ? "Dry run saved. Nothing was sent." : "Submit finished.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto grid max-w-6xl gap-6 px-6 py-8 lg:grid-cols-[320px_1fr]">
      <div>
        <h1 className="text-xl font-medium tracking-tight">Applications</h1>
        <p className="mt-1 text-sm text-foreground/60">{llm?.message}</p>
        <label className="mt-4 flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={autoApply} onChange={(e) => toggleAuto(e.target.checked)} />
          <span>Automatic mode. Skips the approval click. Still dry-runs unless AUTO_APPLY_LIVE is set. {liveApply ? "Live submit is on." : "Live submit is off."}</span>
        </label>
        <div className="mt-4 divide-y divide-border/60 rounded-xl border border-border/60">
          {apps.map((app) => (
            <button key={app.id} type="button" onClick={() => setSelected(app.id)} className={`block w-full px-3 py-3 text-left ${selected === app.id ? "bg-muted" : ""}`}>
              <span className="block text-sm font-medium">{app.job.title}</span>
              <span className="block text-xs text-foreground/60">{app.job.company} · {app.status.replace("_", " ")} · {new Date(app.createdAt).toLocaleDateString()}</span>
            </button>
          ))}
          {!apps.length ? <p className="px-3 py-6 text-sm text-foreground/50">Queued applications show up here.</p> : null}
        </div>
      </div>
      {current ? (
        <section className="space-y-4">
          <div>
            <h2 className="text-lg font-medium">{current.job.title}</h2>
            <p className="text-sm text-foreground/70">{current.job.company} · {current.job.source} · {current.resumeLabel}</p>
            <a className="text-sm underline" href={current.job.url} target="_blank" rel="noreferrer">Open posting</a>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => act("approve")}>Approve</Button>
            <Button type="button" size="sm" variant="outline" onClick={() => act("reject")}>Reject</Button>
            <Button type="button" size="sm" disabled={busy} onClick={() => submit(true)}>Dry-run submit</Button>
            <Button type="button" size="sm" variant="outline" disabled={busy || !liveApply} onClick={() => submit(false)}>Submit live</Button>
          </div>
          {current.notes.map((note) => <p key={note} className="text-sm text-foreground/60">{note}</p>)}
          <div className="space-y-3">
            {current.questions.map((question) => (
              <label key={question.id} className="block space-y-1 text-sm">
                <span className="font-medium">{question.label} {question.required ? <span className="text-foreground/50">(required)</span> : null}</span>
                {question.needsUser ? <span className="block text-xs text-foreground/60">{question.reason}</span> : null}
                {question.options?.length ? (
                  <select
                    className="w-full rounded-lg border border-border/70 bg-background px-3 py-2"
                    value={question.answer}
                    onChange={(e) => setApps((rows) => rows.map((row) => row.id === current.id ? { ...row, questions: row.questions.map((item) => item.id === question.id ? { ...item, answer: e.target.value } : item) } : row))}
                  >
                    <option value="">Choose</option>
                    {question.options.map((option) => <option key={option.value} value={option.label}>{option.label}</option>)}
                  </select>
                ) : (
                  <textarea
                    className="min-h-16 w-full rounded-lg border border-border/70 bg-background px-3 py-2"
                    placeholder={question.draft || "Your answer"}
                    value={question.answer}
                    onChange={(e) => setApps((rows) => rows.map((row) => row.id === current.id ? { ...row, questions: row.questions.map((item) => item.id === question.id ? { ...item, answer: e.target.value } : item) } : row))}
                  />
                )}
              </label>
            ))}
            {current.questions.length ? (
              <Button type="button" size="sm" variant="outline" onClick={() => act("save_answers", current.questions.map((q) => ({ id: q.id, answer: q.answer })))}>Save answers</Button>
            ) : null}
          </div>
          {current.payload ? (
            <div className="space-y-2 rounded-xl border border-border/60 p-4 text-sm">
              <p className="font-medium">{current.payload.dryRun ? "Dry-run payload" : "Submitted payload"} · {current.payload.method} {current.payload.endpoint}</p>
              <p className="text-foreground/60">Resume file {current.payload.resume.filename} ({current.payload.resume.bytes} bytes)</p>
              <dl className="space-y-1">
                {current.payload.fields.map((field) => (
                  <div key={field.name} className="grid grid-cols-[180px_1fr] gap-2">
                    <dt className="truncate font-mono text-xs text-foreground/60">{field.name}</dt>
                    <dd className="whitespace-pre-wrap break-words text-xs">{field.kind === "file" ? field.value : field.value.slice(0, 500)}</dd>
                  </div>
                ))}
              </dl>
              {current.payload.unanswered.length ? <p>Unanswered: {current.payload.unanswered.join("; ")}</p> : null}
              {current.payload.warnings.map((warning) => <p key={warning} className="text-foreground/60">{warning}</p>)}
            </div>
          ) : null}
          {current.error ? <p className="text-sm text-destructive">{current.error}</p> : null}
        </section>
      ) : null}
    </main>
  );
}
