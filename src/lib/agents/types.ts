/** Agent CLIs we can drive. Both run on a subscription, not an API key. */
export type AgentProvider = "claude" | "codex";

/**
 * Capability tier, named after the Claude model family for historical reasons.
 * Codex maps these onto reasoning effort instead of distinct models — see
 * CODEX_EFFORT in codex-cli.ts.
 */
export type ModelTier = "haiku" | "sonnet" | "opus";

export interface AgentCallOptions {
  /** Defaults to resolveProvider() — the AGENT_PROVIDER env var, else "claude". */
  provider?: AgentProvider;
  model?: ModelTier;
  timeoutMs?: number;
  jsonSchema?: object;
  allowedTools?: string[];
  addDirs?: string[];
  signal?: AbortSignal;
  label?: string;
  /** Path to a file whose contents become the full system prompt. */
  systemPromptFile?: string;
  /** Effort level: lower = faster (disables extended thinking). Default "low". */
  effort?: "low" | "medium" | "high" | "max";
}

export const MINIMAL_SYSTEM_PROMPT =
  "You are an expert assistant. Follow the user's instructions exactly. When asked to output JSON, output only valid JSON with no preamble, commentary, or markdown fences.";

export function isAgentProvider(value: unknown): value is AgentProvider {
  return value === "claude" || value === "codex";
}

/**
 * Process-wide default provider. Set AGENT_PROVIDER=codex to run every
 * generation through Codex without touching the request payload.
 */
export function resolveProvider(explicit?: AgentProvider): AgentProvider {
  if (explicit) return explicit;
  const fromEnv = process.env.AGENT_PROVIDER;
  return isAgentProvider(fromEnv) ? fromEnv : "claude";
}
