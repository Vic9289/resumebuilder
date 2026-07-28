import * as cheerio from "cheerio";
import { runAgentOnce, AgentCallOptions, ModelTier } from "@/lib/agents";

const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

/**
 * Retained name for the many existing call sites. The options now carry an
 * optional `provider`, so the same helpers drive Claude or Codex.
 */
export type CallClaudeOptions = AgentCallOptions;

function isUnretryable(msg: string): boolean {
  return (
    msg.includes("Failed to spawn") ||
    msg.includes("aborted by client") ||
    msg.includes("timed out after")
  );
}

export async function callAgentWithRetry(
  prompt: string,
  opts: AgentCallOptions = {},
  maxAttempts = 2
): Promise<string> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (opts.signal?.aborted) throw new Error(`[${opts.label || "agent"}] aborted by client`);
    try {
      return await runAgentOnce(prompt, opts);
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

export async function callAgentJSON<T>(
  prompt: string,
  schema: object,
  opts: Omit<AgentCallOptions, "jsonSchema"> = {},
  maxAttempts = 2
): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (opts.signal?.aborted) throw new Error(`[${opts.label || "agent"}] aborted by client`);
    try {
      const raw = await runAgentOnce(prompt, { ...opts, jsonSchema: schema });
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

export async function callClaude(
  prompt: string,
  model: ModelTier = "haiku",
  timeoutMs = 60000
): Promise<string> {
  return callAgentWithRetry(prompt, { model, timeoutMs });
}

/** @deprecated Prefer callAgentWithRetry — this is the same function under its old name. */
export const callClaudeWithRetry = callAgentWithRetry;

/** @deprecated Prefer callAgentJSON — this is the same function under its old name. */
export const callClaudeJSON = callAgentJSON;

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
