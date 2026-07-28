import { spawn } from "child_process";
import * as os from "os";
import * as cheerio from "cheerio";

const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

const MINIMAL_SYSTEM_PROMPT =
  "You are an expert assistant. Follow the user's instructions exactly. When asked to output JSON, output only valid JSON with no preamble, commentary, or markdown fences.";

export interface CallClaudeOptions {
  model?: "haiku" | "sonnet" | "opus";
  timeoutMs?: number;
  jsonSchema?: object;
  allowedTools?: string[];
  addDirs?: string[];
  signal?: AbortSignal;
  label?: string;
  /** Path to a file whose contents become the full system prompt. Overrides MINIMAL_SYSTEM_PROMPT. */
  systemPromptFile?: string;
  /** Effort level: lower = faster (disables extended thinking). Default "low". */
  effort?: "low" | "medium" | "high" | "max";
}

interface ClaudeJsonEnvelope {
  type: string;
  subtype?: string;
  is_error?: boolean;
  result?: string;
  structured_output?: unknown;
}

function runClaudeOnce(
  prompt: string,
  opts: CallClaudeOptions
): Promise<string> {
  const model = opts.model || "haiku";
  const timeoutMs = opts.timeoutMs || 60000;

  // Always use --output-format json so we get the envelope with metadata.
  // Without --json-schema, we parse the `result` field; with it, we parse `structured_output`.
  const useJsonEnvelope = true;

  const effort = opts.effort || "low";
  const args = [
    "-p",
    "--output-format",
    "json",
    "--model",
    model,
    "--effort",
    effort,
    "--no-session-persistence",
    "--disable-slash-commands",
    // --bare would skip hooks/LSP/auto-memory etc. for faster startup, but it
    // also disables OAuth/keychain auth. Only safe to enable when
    // ANTHROPIC_API_KEY is set in the environment.
    ...(process.env.ANTHROPIC_API_KEY ? ["--bare"] : []),
  ];

  if (opts.systemPromptFile) {
    args.push("--system-prompt-file", opts.systemPromptFile);
  } else {
    args.push("--system-prompt", MINIMAL_SYSTEM_PROMPT);
  }

  if (opts.allowedTools && opts.allowedTools.length > 0) {
    args.push("--tools", opts.allowedTools.join(","));
  } else {
    args.push("--tools", "");
  }

  if (opts.jsonSchema) {
    args.push("--json-schema", JSON.stringify(opts.jsonSchema));
  }

  if (opts.addDirs && opts.addDirs.length > 0) {
    args.push("--add-dir", ...opts.addDirs);
  }

  const label = opts.label || "claude";
  const startedAt = Date.now();

  return new Promise((resolve, reject) => {
    if (opts.signal?.aborted) {
      reject(new Error(`[${label}] aborted before spawn`));
      return;
    }

    console.log(`[${label}] spawning (${model}, timeout ${Math.round(timeoutMs / 1000)}s)`);

    // detached: true creates a new process group so we can kill the whole tree
    // (the claude CLI spawns helper children that would otherwise orphan on SIGTERM).
    const proc = spawn("claude", args, {
      stdio: ["pipe", "pipe", "pipe"],
      cwd: os.tmpdir(),
      env: process.env,
      detached: true,
    });

    let stdout = "";
    let stderr = "";
    let settled = false;
    let killTimer: NodeJS.Timeout | null = null;
    proc.stdout.on("data", (d: Buffer) => {
      stdout += d.toString();
    });
    proc.stderr.on("data", (d: Buffer) => {
      stderr += d.toString();
    });

    const killTree = (sig: NodeJS.Signals) => {
      if (!proc.pid) return;
      try {
        process.kill(-proc.pid, sig);
      } catch {
        try {
          proc.kill(sig);
        } catch {}
      }
    };

    const cleanupAbort = () => {
      if (opts.signal) opts.signal.removeEventListener("abort", onAbort);
      if (killTimer) {
        clearTimeout(killTimer);
        killTimer = null;
      }
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanupAbort();
      killTree("SIGTERM");
      killTimer = setTimeout(() => killTree("SIGKILL"), 1500);
      console.log(`[${label}] aborted by client after ${Math.round((Date.now() - startedAt) / 1000)}s`);
      reject(new Error(`[${label}] aborted by client`));
    };

    if (opts.signal) opts.signal.addEventListener("abort", onAbort, { once: true });

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanupAbort();
      killTree("SIGTERM");
      killTimer = setTimeout(() => killTree("SIGKILL"), 2000);
      console.log(`[${label}] timed out after ${timeoutMs}ms`);
      reject(new Error(`Claude (${model}) timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    proc.on("close", (code: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanupAbort();
      const elapsedSec = Math.round((Date.now() - startedAt) / 1000);
      if (code !== 0) {
        const detail = [
          stderr.trim() && `stderr: ${stderr.trim().slice(0, 500)}`,
          stdout.trim() && `stdout: ${stdout.trim().slice(0, 500)}`,
        ]
          .filter(Boolean)
          .join(" | ");
        console.log(`[${label}] exited ${code} after ${elapsedSec}s`);
        reject(new Error(`Claude (${model}) exited ${code}: ${detail || "no output"}`));
        return;
      }
      if (!stdout.trim()) {
        console.log(`[${label}] empty output after ${elapsedSec}s`);
        reject(new Error(`Claude (${model}) returned empty output. stderr: ${stderr.trim().slice(0, 300)}`));
        return;
      }
      console.log(`[${label}] done in ${elapsedSec}s`);

      if (useJsonEnvelope) {
        try {
          const envelope = JSON.parse(stdout.trim()) as ClaudeJsonEnvelope;
          if (envelope.is_error) {
            reject(new Error(`Claude (${model}) envelope error: ${envelope.result || "unknown"}`));
            return;
          }
          if (envelope.structured_output !== undefined && envelope.structured_output !== null) {
            resolve(JSON.stringify(envelope.structured_output));
            return;
          }
          if (typeof envelope.result === "string") {
            resolve(envelope.result);
            return;
          }
          reject(
            new Error(
              `Claude (${model}) envelope missing structured_output and result. Raw: ${stdout.slice(0, 300)}`
            )
          );
          return;
        } catch (parseErr) {
          const msg = parseErr instanceof Error ? parseErr.message : String(parseErr);
          reject(new Error(`Failed to parse Claude envelope JSON: ${msg}. Raw: ${stdout.slice(0, 300)}`));
          return;
        }
      }

      resolve(stdout);
    });

    proc.on("error", (err: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanupAbort();
      reject(new Error(`Failed to spawn claude: ${err.message}`));
    });

    proc.stdin.write(prompt);
    proc.stdin.end();
  });
}

export async function callClaude(
  prompt: string,
  model: "haiku" | "sonnet" | "opus" = "haiku",
  timeoutMs = 60000
): Promise<string> {
  return callClaudeWithRetry(prompt, { model, timeoutMs });
}

function isUnretryable(msg: string): boolean {
  return (
    msg.includes("Failed to spawn claude") ||
    msg.includes("aborted by client") ||
    msg.includes("timed out after")
  );
}

export async function callClaudeWithRetry(
  prompt: string,
  opts: CallClaudeOptions = {},
  maxAttempts = 2
): Promise<string> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (opts.signal?.aborted) throw new Error(`[${opts.label || "claude"}] aborted by client`);
    try {
      return await runClaudeOnce(prompt, opts);
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (isUnretryable(msg)) throw err;
      if (attempt < maxAttempts) {
        const backoff = 1000 * Math.pow(2, attempt - 1);
        await new Promise((r) => setTimeout(r, backoff));
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

export async function callClaudeJSON<T>(
  prompt: string,
  schema: object,
  opts: Omit<CallClaudeOptions, "jsonSchema"> = {},
  maxAttempts = 2
): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (opts.signal?.aborted) throw new Error(`[${opts.label || "claude"}] aborted by client`);
    try {
      const raw = await runClaudeOnce(prompt, { ...opts, jsonSchema: schema });
      const cleaned = stripMarkdownFences(raw);
      try {
        return JSON.parse(cleaned) as T;
      } catch (parseErr) {
        const pmsg = parseErr instanceof Error ? parseErr.message : String(parseErr);
        throw new Error(`JSON parse failed: ${pmsg}. Raw (first 300 chars): ${raw.slice(0, 300)}`);
      }
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (isUnretryable(msg)) throw err;
      if (attempt < maxAttempts) {
        const backoff = 1500 * Math.pow(2, attempt - 1);
        await new Promise((r) => setTimeout(r, backoff));
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

export function stripMarkdownFences(text: string): string {
  let cleaned = text.trim();

  const fenceMatch = cleaned.match(/```(?:json)?\s*\n([\s\S]*?)\n\s*```/);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }

  if (!cleaned.startsWith("{") && !cleaned.startsWith("[")) {
    const jsonStart = cleaned.indexOf("{");
    if (jsonStart >= 0) {
      cleaned = cleaned.slice(jsonStart);
      let depth = 0;
      let inString = false;
      let escape = false;
      for (let i = 0; i < cleaned.length; i++) {
        const ch = cleaned[i];
        if (escape) {
          escape = false;
          continue;
        }
        if (ch === "\\") {
          escape = true;
          continue;
        }
        if (ch === '"') {
          inString = !inString;
          continue;
        }
        if (inString) continue;
        if (ch === "{") depth++;
        if (ch === "}") {
          depth--;
          if (depth === 0) {
            cleaned = cleaned.slice(0, i + 1);
            break;
          }
        }
      }
    }
  }

  return cleaned;
}

export async function fetchPageText(url: string, maxChars = 8000): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const contentType = res.headers.get("content-type") || "";
    if (contentType && !contentType.includes("text/") && !contentType.includes("html") && !contentType.includes("xml")) {
      throw new Error(`Not HTML (${contentType})`);
    }

    const html = await res.text();
    const $ = cheerio.load(html);

    let jsonLdText = "";
    $('script[type="application/ld+json"]').each((_, el) => {
      try {
        const raw = $(el).html() || "";
        const data = JSON.parse(raw);
        const parts: string[] = [];
        if (data.title) parts.push(`Title: ${data.title}`);
        if (data.description) {
          const desc = data.description.replace(/<[^>]+>/g, " ").replace(/&[a-z]+;/g, " ").replace(/\s+/g, " ").trim();
          parts.push(`Description: ${desc}`);
        }
        if (data.responsibilities) {
          const items = Array.isArray(data.responsibilities) ? data.responsibilities : [data.responsibilities];
          parts.push(`Responsibilities: ${items.join(". ")}`);
        }
        if (data.qualifications) {
          const items = Array.isArray(data.qualifications) ? data.qualifications : [data.qualifications];
          parts.push(`Qualifications: ${items.join(". ")}`);
        }
        if (data.skills) {
          const items = Array.isArray(data.skills) ? data.skills : [data.skills];
          parts.push(`Skills: ${items.join(". ")}`);
        }
        if (data.hiringOrganization?.name) parts.push(`Company: ${data.hiringOrganization.name}`);
        if (parts.length > 0) jsonLdText += parts.join("\n") + "\n";
      } catch {
        // Not valid JSON or not a job posting
      }
    });

    if (jsonLdText.length > 200) {
      return jsonLdText.slice(0, maxChars);
    }

    $("script, style, nav, footer, header, iframe, noscript, svg, img").remove();
    const text = $("body").text().replace(/\s+/g, " ").trim();
    return text.slice(0, maxChars);
  } finally {
    clearTimeout(timeout);
  }
}
