import { promises as fs } from "fs";
import * as os from "os";
import * as path from "path";
import { spawnCli } from "./spawn";
import { subscriptionEnv } from "./env";
import { AgentCallOptions, MINIMAL_SYSTEM_PROMPT, ModelTier } from "./types";

/**
 * Codex exposes one configured model (see ~/.codex/config.toml) rather than a
 * ladder of named tiers, so the tier vocabulary maps onto reasoning effort.
 * Set CODEX_MODEL to pin a specific model instead of the configured default.
 */
const CODEX_EFFORT: Record<ModelTier, "low" | "medium" | "high"> = {
  haiku: "low",
  sonnet: "medium",
  opus: "high",
};

interface CodexEvent {
  type: string;
  item?: { type?: string; text?: string };
  error?: { message?: string } | string;
  message?: string;
}

function parseEvents(stdout: string): CodexEvent[] {
  const events: CodexEvent[] = [];
  for (const line of stdout.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("{")) continue;
    try {
      events.push(JSON.parse(trimmed) as CodexEvent);
    } catch {
      // Non-JSON chatter on stdout; ignore.
    }
  }
  return events;
}

function failureFrom(events: CodexEvent[]): string | null {
  for (const ev of events) {
    if (ev.type === "turn.failed" || ev.type === "error") {
      const err = ev.error;
      const msg = typeof err === "string" ? err : err?.message || ev.message;
      return msg || ev.type;
    }
  }
  return null;
}

/** Last agent message in the event stream — fallback if -o wrote nothing. */
function lastAgentMessage(events: CodexEvent[]): string | null {
  for (let i = events.length - 1; i >= 0; i--) {
    const ev = events[i];
    if (ev.type === "item.completed" && ev.item?.type === "agent_message" && ev.item.text) {
      return ev.item.text;
    }
  }
  return null;
}

/**
 * Run one `codex exec` turn on the ChatGPT subscription.
 *
 * Auth note: subscriptionEnv() strips OPENAI_API_KEY so the CLI falls through
 * to the stored ChatGPT sign-in (verify with `codex login status`).
 *
 * Shape differences vs. the Claude provider, all handled here:
 *  - no --system-prompt flag, so the system prompt is prepended to the prompt
 *  - --output-schema takes a FILE, not an inline JSON string
 *  - the final message comes from -o <file>; stdout carries JSONL events
 *  - no way to disable tools outright; -s read-only is the closest guard
 */
export async function runCodexOnce(prompt: string, opts: AgentCallOptions): Promise<string> {
  const tier = opts.model || "haiku";
  const timeoutMs = opts.timeoutMs || 60000;
  const requested = opts.effort || CODEX_EFFORT[tier];
  // Codex has no "max" reasoning level.
  const effort = requested === "max" ? "high" : requested;

  const systemPrompt = opts.systemPromptFile
    ? await fs.readFile(opts.systemPromptFile, "utf8")
    : MINIMAL_SYSTEM_PROMPT;

  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), "codex-agent-"));
  const outputFile = path.join(workDir, "last-message.txt");

  try {
    const args = [
      "exec",
      "--json",
      "--sandbox",
      "read-only",
      "--skip-git-repo-check",
      // Don't leave session files behind for a one-shot generation.
      "--ephemeral",
      "--color",
      "never",
      "--cd",
      workDir,
      "--output-last-message",
      outputFile,
      "-c",
      `model_reasoning_effort="${effort}"`,
    ];

    const model = process.env.CODEX_MODEL;
    if (model) args.push("--model", model);

    if (opts.jsonSchema) {
      const schemaFile = path.join(workDir, "schema.json");
      await fs.writeFile(schemaFile, JSON.stringify(opts.jsonSchema), "utf8");
      args.push("--output-schema", schemaFile);
    }

    if (opts.addDirs && opts.addDirs.length > 0) {
      args.push("--add-dir", ...opts.addDirs);
    }

    // Read the prompt from stdin, matching how the Claude provider feeds input.
    args.push("-");

    const describe = `Codex (${model || "configured default"}, effort ${effort})`;
    const { stdout } = await spawnCli({
      command: "codex",
      args,
      prompt: `${systemPrompt}\n\n---\n\n${prompt}`,
      timeoutMs,
      cwd: workDir,
      env: subscriptionEnv("codex"),
      signal: opts.signal,
      label: opts.label || "codex",
      describe,
    });

    const events = parseEvents(stdout);
    const failure = failureFrom(events);
    if (failure) {
      throw new Error(`${describe} failed: ${failure}`);
    }

    let result = "";
    try {
      result = (await fs.readFile(outputFile, "utf8")).trim();
    } catch {
      // -o file missing; fall back to the event stream below.
    }
    if (!result) {
      result = (lastAgentMessage(events) || "").trim();
    }
    if (!result) {
      throw new Error(`${describe} returned empty output. Raw: ${stdout.slice(0, 300)}`);
    }
    return result;
  } finally {
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}
