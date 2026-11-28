"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { RemoteFilter, ScoredJob, SearchCriteria } from "@/types/builder";

const inputClass = "w-full rounded-lg border border-border/70 bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring/30";

function list(value: string): string[] {
  return value.split(",").map((item) => item.trim()).filter(Boolean);
}

export function JobsPage() {
  const [criteria, setCriteria] = useState<SearchCriteria | null>(null);
  const [boards, setBoards] = useState("");
  const [results, setResults] = useState<ScoredJob[]>([]);
  const [errors, setErrors] = useState<{ board: string; message: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [queued, setQueued] = useState<string>("");

  useEffect(() => {
    fetch("/api/settings")
      .then((res) => res.json())
      .then((data) => {
        setCriteria(data.settings.criteria);
        setBoards(data.settings.criteria.boards.map((board: { source: string; token: string }) => `${board.source}:${board.token}`).join("\n"));
      })
      .catch(() => toast.error("Could not load search settings"));
  }, []);

  async function search() {
    if (!criteria) return;
    setBusy(true);
    try {
      const next = {
        ...criteria,
        boards: boards.split(/\n+/).map((line) => line.trim()).filter(Boolean).map((line) => {
          const [source, token] = line.split(":");
          return { source, token: (token || "").trim() };
        }).filter((board) => board.source === "greenhouse" || board.source === "lever" || board.source === "ashby"),
      };
      const res = await fetch("/api/jobs/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ criteria: next }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Search failed");
      setResults(data.jobs || []);
      setErrors(data.errors || []);
      setCriteria(data.criteria);
      if (!data.jobs?.length) toast.message("No matches. Broaden the titles or keywords.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Search failed");
    } finally {
      setBusy(false);
    }
  }

  async function queue(job: ScoredJob["job"]) {
    setQueued(job.id);
    try {
      const res = await fetch("/api/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ job }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not queue");
      toast.success(`${job.title} is in the review queue`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not queue");
    } finally {
      setQueued("");
    }
  }

  if (!criteria) return <main className="mx-auto max-w-6xl px-6 py-10 text-sm">Loading search…</main>;

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-6 py-8">
      <div>
        <h1 className="text-xl font-medium tracking-tight">Find roles</h1>
        <p className="mt-1 max-w-2xl text-sm text-foreground/60">
          Search public Greenhouse, Lever, and Ashby boards. Remote includes hybrid. Queueing tailors your profile and waits for review unless automatic mode is on.
        </p>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="space-y-1 text-sm">Titles
          <input className={inputClass} value={criteria.titles.join(", ")} onChange={(e) => setCriteria({ ...criteria, titles: list(e.target.value) })} />
        </label>
        <label className="space-y-1 text-sm">Locations
          <input className={inputClass} value={criteria.locations.join(", ")} placeholder="Austin, New York" onChange={(e) => setCriteria({ ...criteria, locations: list(e.target.value) })} />
        </label>
        <label className="space-y-1 text-sm">Keywords
          <input className={inputClass} value={criteria.keywords.join(", ")} placeholder="python, product" onChange={(e) => setCriteria({ ...criteria, keywords: list(e.target.value) })} />
        </label>
        <label className="space-y-1 text-sm">Workplace
          <select className={inputClass} value={criteria.remote} onChange={(e) => setCriteria({ ...criteria, remote: e.target.value as RemoteFilter })}>
            <option value="any">Any</option>
            <option value="remote">Remote or hybrid</option>
            <option value="onsite">Onsite or hybrid</option>
          </select>
        </label>
        <label className="space-y-1 text-sm md:col-span-2">Boards, one per line
          <textarea className={`${inputClass} min-h-24 font-mono`} value={boards} onChange={(e) => setBoards(e.target.value)} />
        </label>
      </div>
      <Button type="button" size="sm" disabled={busy} onClick={search}>{busy ? "Searching…" : "Search"}</Button>
      {errors.length ? (
        <ul className="text-sm text-foreground/60">{errors.map((error) => <li key={error.board}>{error.board}: {error.message}</li>)}</ul>
      ) : null}
      <div className="divide-y divide-border/60 rounded-xl border border-border/60">
        {results.map((row) => (
          <div key={row.job.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <a href={row.job.url} target="_blank" rel="noreferrer" className="font-medium hover:underline">{row.job.title}</a>
              <p className="text-sm text-foreground/70">{row.job.company} · {row.job.location || "Location not listed"} · {row.job.workplace} · {row.job.source}</p>
              <p className="text-xs text-foreground/50">{row.reasons.join(" · ")}</p>
            </div>
            <Button type="button" size="sm" variant="outline" disabled={queued === row.job.id} onClick={() => queue(row.job)}>
              {queued === row.job.id ? "Queuing…" : "Queue"}
            </Button>
          </div>
        ))}
        {!results.length ? <p className="px-4 py-6 text-sm text-foreground/50">Search results show up here.</p> : null}
      </div>
    </main>
  );
}
