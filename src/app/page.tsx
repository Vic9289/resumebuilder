"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  RoleType,
  ROLE_LABELS,
  ApplicationRow,
  ApplicationBatch,
  TailoredResume,
  CoverLetter,
  RowStatus,
} from "@/types/resume";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { parsePaste } from "@/lib/parse-paste";
import { toast } from "sonner";

const BATCHES_KEY = "rb-batches";
const CURRENT_BATCH_KEY = "rb-current-batch";
const COVER_KEY = "rb-cover";
const PROVIDER_KEY = "rb-provider";

/** Agent CLIs the backend can drive. Both run on a subscription, not an API key. */
const PROVIDERS = ["claude", "codex"] as const;
type Provider = (typeof PROVIDERS)[number];
const MAX_HISTORY = 30;

const ALL_ROLES: RoleType[] = [
  "software-engineer",
  "frontend-engineer",
  "backend-engineer",
  "fullstack-engineer",
  "ai-engineer",
  "product-engineer",
  "product-manager",
  "ui-ux-designer",
];

function newBatch(): ApplicationBatch {
  const now = Date.now();
  return {
    id: `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: now,
    updatedAt: now,
    rows: [],
  };
}

function safeName(str: string) {
  return (str || "resume").replace(/[^a-zA-Z0-9]/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "");
}

function formatDate(ms: number): string {
  const d = new Date(ms);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

function batchLabel(b: ApplicationBatch): string {
  if (b.rows.length === 0) return "(empty)";
  const companies = Array.from(new Set(b.rows.map((r) => r.company).filter(Boolean))).slice(0, 3);
  return `${b.rows.length} job${b.rows.length === 1 ? "" : "s"} — ${companies.join(", ") || "no company"}`;
}

export default function Home() {
  const [batch, setBatch] = useState<ApplicationBatch>(() => newBatch());
  const [history, setHistory] = useState<ApplicationBatch[]>([]);
  const [pasteText, setPasteText] = useState("");
  const [enableCoverLetter, setEnableCoverLetter] = useState(false);
  const [provider, setProvider] = useState<Provider>("claude");
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [showHistory, setShowHistory] = useState(false);
  const [previewRowId, setPreviewRowId] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewKind, setPreviewKind] = useState<"resume" | "cover">("resume");
  const [previewLoading, setPreviewLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  /** Authoritative current preview blob URL. State lags so we revoke off this. */
  const previewUrlRef = useRef<string | null>(null);

  // Load on mount
  useEffect(() => {
    try {
      const cur = localStorage.getItem(CURRENT_BATCH_KEY);
      if (cur) setBatch(JSON.parse(cur) as ApplicationBatch);
    } catch {}
    try {
      const h = localStorage.getItem(BATCHES_KEY);
      if (h) setHistory(JSON.parse(h) as ApplicationBatch[]);
    } catch {}
    setEnableCoverLetter(localStorage.getItem(COVER_KEY) === "1");
    const savedProvider = localStorage.getItem(PROVIDER_KEY);
    if (PROVIDERS.includes(savedProvider as Provider)) setProvider(savedProvider as Provider);
  }, []);

  // Auto-save current batch (debounced 400ms; warns once on quota)
  useEffect(() => {
    const id = setTimeout(() => {
      try {
        localStorage.setItem(CURRENT_BATCH_KEY, JSON.stringify(batch));
      } catch (err) {
        console.warn("Current batch save failed:", err);
        toast.error("Local storage full — current batch may not be saved. Try deleting old batches in History.");
      }
    }, 400);
    return () => clearTimeout(id);
  }, [batch]);

  useEffect(() => {
    try {
      localStorage.setItem(COVER_KEY, enableCoverLetter ? "1" : "0");
    } catch {}
  }, [enableCoverLetter]);

  useEffect(() => {
    try {
      localStorage.setItem(PROVIDER_KEY, provider);
    } catch {}
  }, [provider]);

  // History save: trim until it fits if quota exceeded. If we had to trim, sync
  // the React state to what's actually persisted so we don't keep re-trying the
  // full size on every subsequent change.
  useEffect(() => {
    let toSave = history;
    let trimmed = false;
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        localStorage.setItem(BATCHES_KEY, JSON.stringify(toSave));
        if (trimmed) {
          const dropped = history.length - toSave.length;
          setHistory(toSave);
          toast.error(`Storage full — dropped ${dropped} old batch${dropped === 1 ? "" : "es"} to fit.`);
        }
        return;
      } catch {
        if (toSave.length === 0) return;
        toSave = toSave.slice(0, Math.max(1, Math.floor(toSave.length / 2)));
        trimmed = true;
      }
    }
    console.warn("Could not save batch history even after trimming");
  }, [history]);

  // Elapsed timer while loading
  useEffect(() => {
    if (!loading) {
      setElapsedSec(0);
      return;
    }
    const startedAt = Date.now();
    const id = setInterval(() => setElapsedSec(Math.round((Date.now() - startedAt) / 1000)), 1000);
    return () => clearInterval(id);
  }, [loading]);

  const updateRow = useCallback((id: string, patch: Partial<ApplicationRow>) => {
    setBatch((b) => ({
      ...b,
      updatedAt: Date.now(),
      rows: b.rows.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    }));
  }, []);

  const removeRow = (id: string) => {
    setBatch((b) => ({ ...b, updatedAt: Date.now(), rows: b.rows.filter((r) => r.id !== id) }));
  };

  function appendPaste() {
    const newRows = parsePaste(pasteText);
    if (newRows.length === 0) {
      toast.error("Nothing parsed from input");
      return;
    }
    setBatch((b) => ({ ...b, updatedAt: Date.now(), rows: [...b.rows, ...newRows] }));
    setPasteText("");
    toast.success(`Added ${newRows.length} row${newRows.length === 1 ? "" : "s"}`);
  }

  function archiveCurrentAndStartNew() {
    if (batch.rows.length === 0) {
      toast.message("Nothing to archive");
      return;
    }
    setHistory((h) => [batch, ...h].slice(0, MAX_HISTORY));
    setBatch(newBatch());
    toast.success("Archived current batch");
  }

  function loadBatch(id: string) {
    const target = history.find((b) => b.id === id);
    if (!target) return;
    // Archive current if non-empty and not already in history
    if (batch.rows.length > 0 && !history.some((b) => b.id === batch.id)) {
      setHistory((h) => [batch, ...h.filter((x) => x.id !== id)].slice(0, MAX_HISTORY));
    }
    setBatch(target);
    setShowHistory(false);
    toast.success("Loaded batch");
  }

  function deleteHistoryBatch(id: string) {
    setHistory((h) => h.filter((b) => b.id !== id));
  }

  async function downloadRowPdf(row: ApplicationRow) {
    if (!row.resume) return;
    try {
      const res = await fetch("/api/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resume: row.resume }),
      });
      if (!res.ok) throw new Error("PDF render failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${safeName(row.title)}_${safeName(row.company)}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Download failed");
    }
  }

  async function downloadRowCoverLetterPdf(row: ApplicationRow) {
    if (!row.coverLetter) return;
    try {
      const res = await fetch("/api/cover-letter-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ coverLetter: row.coverLetter }),
      });
      if (!res.ok) throw new Error("Cover letter PDF failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${safeName(row.title)}_${safeName(row.company)}_cover_letter.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Download failed");
    }
  }

  function handleCancel() {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
      setStatus("Cancelling...");
    }
  }

  async function openPreview(row: ApplicationRow, kind: "resume" | "cover") {
    if (kind === "resume" && !row.resume) return;
    if (kind === "cover" && !row.coverLetter) return;

    setPreviewRowId(row.id);
    setPreviewKind(kind);
    setPreviewLoading(true);

    // Revoke any URL we currently hold (via ref, since state lags). Reset to null.
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewUrl(null);

    try {
      const endpoint = kind === "resume" ? "/api/pdf" : "/api/cover-letter-pdf";
      const body = kind === "resume" ? { resume: row.resume } : { coverLetter: row.coverLetter };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error("PDF render failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      previewUrlRef.current = url;
      setPreviewUrl(url);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Preview failed");
      setPreviewRowId(null);
    } finally {
      setPreviewLoading(false);
    }
  }

  function closePreview() {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewUrl(null);
    setPreviewRowId(null);
  }

  // ESC closes preview
  useEffect(() => {
    if (!previewRowId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closePreview();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewRowId]);

  // Release any held blob URL when the page unmounts
  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []);

  /**
   * Stream a generation for the given rows. Sets loading state, marks rows as
   * queued, and streams SSE events. The rows are assumed to already be in the
   * batch (committed to state).
   */
  async function runRows(rowsToRun: ApplicationRow[]) {
    if (rowsToRun.length === 0) return;
    if (loading) {
      toast.error("Generation already in progress");
      return;
    }

    setLoading(true);
    setStatus("Starting...");
    const controller = new AbortController();
    abortRef.current = controller;

    const runIds = new Set(rowsToRun.map((r) => r.id));
    setBatch((b) => ({
      ...b,
      updatedAt: Date.now(),
      rows: b.rows.map((r) =>
        runIds.has(r.id)
          ? { ...r, status: r.kind === "url" ? "pending" : "generating", statusDetail: "", errors: [] }
          : r
      ),
    }));

    const payload = {
      entries: rowsToRun.map((r) => ({
        id: r.id,
        kind: r.kind,
        source: r.source,
        role: r.role,
        roleLocked: r.roleLocked,
        title: r.title,
        company: r.company,
      })),
      enableCoverLetter,
      provider,
    };

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
        throw new Error(err.error || "Generation failed");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let idx;
        while ((idx = buf.indexOf("\n\n")) !== -1) {
          const block = buf.slice(0, idx);
          buf = buf.slice(idx + 2);
          let event = "message";
          let data = "";
          for (const line of block.split("\n")) {
            if (line.startsWith("event: ")) event = line.slice(7).trim();
            else if (line.startsWith("data: ")) data += line.slice(6);
          }
          if (!data) continue;
          try {
            const p = JSON.parse(data);
            handleStreamEvent(event, p);
          } catch {
            // ignore bad frames
          }
        }
      }
    } catch (err) {
      const cancelled = err instanceof Error && err.name === "AbortError";
      const msg = cancelled ? "Cancelled" : err instanceof Error ? err.message : "Unknown error";
      if (cancelled) toast.message(msg);
      else toast.error(msg);

      setBatch((b) => ({
        ...b,
        updatedAt: Date.now(),
        rows: b.rows.map((r) =>
          runIds.has(r.id) && r.status !== "done"
            ? { ...r, status: "error", statusDetail: msg }
            : r
        ),
      }));
    } finally {
      setLoading(false);
      setStatus("");
      abortRef.current = null;
    }
  }

  async function handleGenerate() {
    // Parse any pending paste text synchronously so we can include it in this run
    // without waiting for a React commit cycle (avoids stale-state race).
    const parsedNow = pasteText.trim() ? parsePaste(pasteText) : [];
    const allRows = [...batch.rows, ...parsedNow];
    const pending = allRows.filter((r) => r.status !== "done");
    if (pending.length === 0) {
      toast.error("No rows to generate");
      return;
    }

    if (parsedNow.length > 0) {
      setBatch((b) => ({ ...b, updatedAt: Date.now(), rows: [...b.rows, ...parsedNow] }));
      setPasteText("");
    }

    await runRows(pending);
  }

  async function handleRetry(rowId: string) {
    const row = batch.rows.find((r) => r.id === rowId);
    if (!row) return;
    await runRows([row]);
  }

  function handleStreamEvent(event: string, p: Record<string, unknown>) {
    if (event === "progress") {
      const type = String(p.type || "");
      const entryId = p.entryId ? String(p.entryId) : null;
      const detail = String(p.detail || "");
      const elapsed = Number(p.elapsed || 0);
      const headline = (() => {
        switch (type) {
          case "baselines:loading": return "Loading baselines";
          case "baselines:loaded": return "Baselines loaded";
          case "mode": return "";
          case "entry:scraping": return "Scraping";
          case "entry:scraped": return "Scraped";
          case "entry:error": return `Error: ${detail}`;
          case "resume:start": return "Generating resume";
          case "resume:rendering": return "Rendering PDF";
          case "resume:tightening": return "Tightening for 1 page";
          case "resume:expanding": return "Expanding to fill page";
          case "resume:done": return "Resume done";
          case "cover:start": return "Generating cover letter";
          case "cover:done": return "Cover letter done";
          case "job:done": return "Job complete";
          case "done": return `Done — ${detail}`;
          default: return "";
        }
      })();
      if (!headline) return;
      setStatus(`${elapsed}s · ${headline}`);

      if (!entryId) return;

      const statusMap: Record<string, RowStatus> = {
        "entry:scraping": "scraping",
        "entry:scraped": "scraping",
        "resume:start": "generating",
        "resume:rendering": "rendering",
        "resume:tightening": "tightening",
        "resume:expanding": "tightening",
        "resume:done": "rendering",
        "cover:start": "generating",
        "job:done": "done",
      };

      if (type === "entry:error") {
        updateRow(entryId, { status: "error", statusDetail: detail });
        return;
      }
      if (type === "entry:scraped") {
        // detail format: "company :: title"; role comes as its own field from the server.
        const [company, title] = detail.split("::").map((s) => s.trim());
        const patch: Partial<ApplicationRow> = { status: "scraping", statusDetail: "scraped" };
        if (company) patch.company = company;
        if (title) patch.title = title;
        if (typeof p.role === "string") patch.role = p.role as RoleType;
        updateRow(entryId, patch);
        return;
      }
      const mapped = statusMap[type];
      if (mapped) updateRow(entryId, { status: mapped, statusDetail: detail });
    } else if (event === "entry:done") {
      const entryId = String(p.entryId || "");
      const result = p.result as { resumes?: TailoredResume[]; coverLetter?: CoverLetter | null; errors?: string[]; companyName?: string; jobTitle?: string };
      const resume = (result.resumes && result.resumes[0]) || null;
      updateRow(entryId, {
        status: result.errors && result.errors.length > 0 && !resume ? "error" : "done",
        statusDetail: result.errors?.[0] || "",
        resume,
        coverLetter: result.coverLetter || null,
        errors: result.errors || [],
        ...(resume ? { company: resume.companyName || "", title: resume.jobTitle || "" } : {}),
      });
    } else if (event === "error") {
      const msg = String((p as { error?: string }).error || "Unknown stream error");
      toast.error(msg);
    }
  }

  // Count includes existing pending rows + a rough estimate of pasted-but-not-added entries
  // (one entry per non-empty paragraph). Lets the button reflect what Generate will actually do.
  const pastePreviewCount = pasteText.trim() ? pasteText.trim().split(/\n\s*\n+/).length : 0;
  const pendingCount = batch.rows.filter((r) => r.status !== "done").length + pastePreviewCount;

  return (
    <main className="max-w-6xl mx-auto px-6 py-12 space-y-6">
      <header className="flex items-baseline justify-between gap-4">
        <h1 className="text-xl font-medium tracking-tight">Resume Builder</h1>
        <div className="flex items-center gap-4 text-[12px] text-foreground/50">
          <button
            type="button"
            onClick={() => setShowHistory((s) => !s)}
            className="hover:text-foreground transition-colors"
          >
            History {history.length > 0 ? `(${history.length})` : ""}
          </button>
          <button
            type="button"
            onClick={archiveCurrentAndStartNew}
            className="hover:text-foreground transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            disabled={batch.rows.length === 0}
          >
            New batch
          </button>
        </div>
      </header>

      {/* History panel */}
      {showHistory && (
        <div className="rounded-xl border border-border/50 divide-y divide-border/40 max-h-[280px] overflow-y-auto">
          {history.length === 0 ? (
            <p className="text-[12px] text-foreground/40 px-4 py-3">No archived batches</p>
          ) : (
            history.map((b) => (
              <div key={b.id} className="flex items-center gap-3 px-4 py-2.5 hover:bg-foreground/[0.02]">
                <button
                  type="button"
                  onClick={() => loadBatch(b.id)}
                  className="flex-1 min-w-0 text-left"
                >
                  <div className="text-[12px] truncate">{batchLabel(b)}</div>
                  <div className="text-[10px] text-foreground/40">{formatDate(b.updatedAt)}</div>
                </button>
                <button
                  type="button"
                  onClick={() => deleteHistoryBatch(b.id)}
                  className="text-[14px] leading-none text-foreground/30 hover:text-foreground transition-colors"
                  title="Delete batch"
                >
                  ×
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* Paste input */}
      <div className="space-y-3">
        <Textarea
          placeholder={"Paste links or job descriptions. Separate entries with blank lines. ⌘↵ to generate."}
          className="min-h-[120px] text-[13px] leading-relaxed rounded-xl border-border/50"
          value={pasteText}
          onChange={(e) => setPasteText(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              if (!loading) handleGenerate();
            }
          }}
        />
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 text-[12px] text-foreground/60 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={enableCoverLetter}
                onChange={(e) => setEnableCoverLetter(e.target.checked)}
                className="h-3.5 w-3.5 accent-foreground"
              />
              <span>Also generate cover letters</span>
            </label>
            <label className="flex items-center gap-2 text-[12px] text-foreground/60 select-none">
              <span>Agent</span>
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value as Provider)}
                disabled={loading}
                className="rounded-md border border-foreground/15 bg-transparent px-1.5 py-0.5 text-[12px] outline-none disabled:opacity-50"
              >
                {PROVIDERS.map((p) => (
                  <option key={p} value={p}>
                    {p === "claude" ? "Claude" : "Codex"}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex items-center gap-3">
            {loading && (
              <span className="text-[11px] text-foreground/50 tabular-nums">
                {elapsedSec}s · {status}
              </span>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={appendPaste}
              disabled={!pasteText.trim() || loading}
              className="rounded-lg"
            >
              Add
            </Button>
            {loading ? (
              <Button type="button" variant="outline" size="sm" onClick={handleCancel} className="rounded-lg">
                Cancel
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                onClick={handleGenerate}
                disabled={pendingCount === 0 && !pasteText.trim()}
                className="rounded-lg"
              >
                Generate{pendingCount > 0 ? ` (${pendingCount})` : ""}
              </Button>
            )}
          </div>
        </div>
        <p className="text-[11px] text-foreground/35">
          Baselines: ~/Downloads/resume-swe.pdf, ~/Downloads/resume-pm.pdf
        </p>
      </div>

      {/* Preview overlay */}
      {previewRowId && (
        <div
          className="fixed inset-0 z-50 bg-background/85 backdrop-blur-sm flex flex-col"
          onClick={(e) => { if (e.target === e.currentTarget) closePreview(); }}
        >
          <div className="flex items-center justify-between px-5 py-3 border-b border-border/40">
            <div className="text-[12px] text-foreground/60">
              {previewKind === "resume" ? "Resume" : "Cover letter"} preview
              {previewLoading ? " · rendering..." : ""}
            </div>
            <div className="flex items-center gap-4 text-[12px]">
              {previewUrl && (
                <a
                  href={previewUrl}
                  download={(() => {
                    const row = batch.rows.find((r) => r.id === previewRowId);
                    if (!row) return "preview.pdf";
                    return `${safeName(row.title)}_${safeName(row.company)}${previewKind === "cover" ? "_cover_letter" : ""}.pdf`;
                  })()}
                  className="hover:underline underline-offset-2"
                >
                  Download
                </a>
              )}
              <button
                type="button"
                onClick={closePreview}
                className="text-foreground/50 hover:text-foreground transition-colors"
              >
                Close (esc)
              </button>
            </div>
          </div>
          <div className="flex-1 min-h-0 p-5">
            {previewUrl ? (
              <iframe
                src={previewUrl}
                title="PDF preview"
                className="w-full h-full rounded-lg border border-border/40 bg-white"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-[12px] text-foreground/40">
                Loading...
              </div>
            )}
          </div>
        </div>
      )}

      {/* Table */}
      {batch.rows.length === 0 ? null : (
        <div className="rounded-xl border border-border/50 overflow-hidden">
          <table className="w-full text-[12px]">
            <thead>
              <tr className="text-[10px] uppercase tracking-[0.08em] text-foreground/40">
                <th className="text-left px-3 py-2.5 font-normal w-10"></th>
                <th className="text-left px-3 py-2.5 font-normal">Title</th>
                <th className="text-left px-3 py-2.5 font-normal">Company</th>
                <th className="text-left px-3 py-2.5 font-normal w-44">Role</th>
                <th className="text-left px-3 py-2.5 font-normal w-28">Status</th>
                <th className="text-left px-3 py-2.5 font-normal w-36">Files</th>
                <th className="text-center px-3 py-2.5 font-normal w-16">Sent</th>
                <th className="text-center px-3 py-2.5 font-normal w-10"></th>
              </tr>
            </thead>
            <tbody>
              {batch.rows.map((row, i) => (
                <tr key={row.id} className="border-t border-border/40 group">
                  <td className="px-3 py-2 text-foreground/30 tabular-nums">{i + 1}</td>
                  <td className="px-3 py-2">
                    <input
                      type="text"
                      value={row.title}
                      onChange={(e) => updateRow(row.id, { title: e.target.value })}
                      className="w-full bg-transparent outline-none px-0 py-0.5 focus:bg-foreground/[0.03] rounded"
                    />
                    {row.kind === "url" && (
                      <a
                        href={row.source}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block text-[10px] text-foreground/35 hover:text-foreground truncate transition-colors"
                        title={`Open ${row.source}`}
                      >
                        {row.source}
                      </a>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="text"
                      value={row.company}
                      onChange={(e) => updateRow(row.id, { company: e.target.value })}
                      className="w-full bg-transparent outline-none px-0 py-0.5 focus:bg-foreground/[0.03] rounded"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <select
                      value={row.role}
                      onChange={(e) => updateRow(row.id, { role: e.target.value as RoleType, roleLocked: true })}
                      className="w-full bg-transparent text-[11px] outline-none cursor-pointer py-0.5 hover:bg-foreground/[0.03] rounded px-1"
                      title={row.roleLocked ? "Locked — won't be overridden by scrape" : "Auto-guessed; will refine after scrape"}
                    >
                      {ALL_ROLES.map((r) => (
                        <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-2">
                    <StatusBadge status={row.status} detail={row.statusDetail} />
                  </td>
                  <td className="px-3 py-2">
                    {row.resume ? (
                      <div className="flex gap-3 text-[11px]">
                        <button
                          type="button"
                          onClick={() => openPreview(row, "resume")}
                          className="hover:underline underline-offset-2"
                        >
                          Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadRowPdf(row)}
                          className="hover:underline underline-offset-2"
                        >
                          Resume
                        </button>
                        {row.coverLetter && (
                          <button
                            type="button"
                            onClick={() => downloadRowCoverLetterPdf(row)}
                            className="hover:underline underline-offset-2"
                          >
                            Cover
                          </button>
                        )}
                      </div>
                    ) : row.status === "error" ? (
                      <button
                        type="button"
                        onClick={() => handleRetry(row.id)}
                        disabled={loading}
                        className="text-[11px] hover:underline underline-offset-2 disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        Retry
                      </button>
                    ) : (
                      <span className="text-[11px] text-foreground/25">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-center">
                    <input
                      type="checkbox"
                      checked={row.applied}
                      onChange={(e) => updateRow(row.id, { applied: e.target.checked })}
                      className="h-3.5 w-3.5 accent-foreground"
                    />
                  </td>
                  <td className="px-3 py-2 text-center">
                    <button
                      type="button"
                      onClick={() => removeRow(row.id)}
                      className="text-foreground/25 hover:text-foreground transition-colors text-[14px] leading-none opacity-0 group-hover:opacity-100"
                      title="Remove row"
                    >
                      ×
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}

function StatusBadge({ status, detail }: { status: RowStatus; detail: string }) {
  const working = status === "scraping" || status === "generating" || status === "rendering" || status === "tightening";
  const label =
    status === "pending" ? "—" :
    status === "done" ? "done" :
    status === "error" ? "error" :
    status;
  const cls =
    status === "done" ? "text-foreground" :
    status === "error" ? "text-foreground/60 italic" :
    working ? "text-foreground/70" :
    "text-foreground/30";
  return (
    <span className={`inline-flex items-center gap-1.5 text-[11px] tabular-nums ${cls}`} title={detail || status}>
      {working ? <span className="inline-block h-1 w-1 rounded-full bg-current animate-pulse" /> : null}
      {label}
    </span>
  );
}
