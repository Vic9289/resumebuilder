import * as os from "os";
import { spawnCli } from "./spawn";
import { subscriptionEnv } from "./env";
import { AgentCallOptions, MINIMAL_SYSTEM_PROMPT } from "./types";

interface ClaudeJsonEnvelope {
  type: string;
  subtype?: string;
  is_error?: boolean;
  result?: string;
  structured_output?: unknown;
}

/**
 * Run one `claude -p` turn on the Claude subscription.
 *
 * Auth note: we never pass --bare. It skips hooks/LSP/auto-memory for a faster
 * startup, but it also disables OAuth/keychain auth, which is exactly the
 * subscription credential we want to use. subscriptionEnv() additionally
 * removes ANTHROPIC_API_KEY so an ambient key can't quietly take over billing.
 */
export async function runClaudeOnce(prompt: string, opts: AgentCallOptions): Promise<string> {
  const model = opts.model || "haiku";
  const timeoutMs = opts.timeoutMs || 60000;
  const effort = opts.effort || "low";

  // Always --output-format json so we get the envelope with metadata.
  // Without --json-schema we read `result`; with it we read `structured_output`.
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

  const describe = `Claude (${model})`;
  const { stdout } = await spawnCli({
    command: "claude",
    args,
    prompt,
    timeoutMs,
    cwd: os.tmpdir(),
    env: subscriptionEnv("claude"),
    signal: opts.signal,
    label: opts.label || "claude",
    describe,
  });

  if (!stdout.trim()) {
    throw new Error(`${describe} returned empty output.`);
  }

  let envelope: ClaudeJsonEnvelope;
  try {
    envelope = JSON.parse(stdout.trim()) as ClaudeJsonEnvelope;
  } catch (parseErr) {
    const msg = parseErr instanceof Error ? parseErr.message : String(parseErr);
    throw new Error(`Failed to parse Claude envelope JSON: ${msg}. Raw: ${stdout.slice(0, 300)}`);
  }

  if (envelope.is_error) {
    throw new Error(`${describe} envelope error: ${envelope.result || "unknown"}`);
  }
  if (envelope.structured_output !== undefined && envelope.structured_output !== null) {
    return JSON.stringify(envelope.structured_output);
  }
  if (typeof envelope.result === "string") {
    return envelope.result;
  }
  throw new Error(
    `${describe} envelope missing structured_output and result. Raw: ${stdout.slice(0, 300)}`
  );
}
