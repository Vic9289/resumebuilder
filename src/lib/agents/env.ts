import { AgentProvider } from "./types";

/**
 * Env vars that would silently switch a CLI from subscription auth to
 * metered API-key billing. We strip them from the child environment so
 * generation always draws on the logged-in subscription:
 *
 *   claude -> OAuth/keychain (Claude subscription)
 *   codex  -> ChatGPT sign-in (`codex login status` => "Logged in using ChatGPT")
 *
 * Without this, an `ANTHROPIC_API_KEY` exported in whatever shell started
 * `next dev` would be inherited through `env: process.env` and billed per token.
 */
const API_KEY_VARS: Record<AgentProvider, string[]> = {
  claude: ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_BASE_URL"],
  codex: ["OPENAI_API_KEY", "OPENAI_BASE_URL"],
};

/**
 * A copy of process.env with the given provider's API-key variables removed,
 * forcing the CLI to fall back to its stored subscription credentials.
 */
export function subscriptionEnv(provider: AgentProvider): NodeJS.ProcessEnv {
  const env = { ...process.env };
  for (const key of API_KEY_VARS[provider]) {
    delete env[key];
  }
  return env;
}

/** Names of any API-key vars we stripped — used only for a one-time log line. */
export function strippedKeys(provider: AgentProvider): string[] {
  return API_KEY_VARS[provider].filter((k) => process.env[k]);
}
