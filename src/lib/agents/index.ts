import { runClaudeOnce } from "./claude-cli";
import { runCodexOnce } from "./codex-cli";
import { strippedKeys } from "./env";
import { AgentCallOptions, resolveProvider } from "./types";

export * from "./types";

let loggedAuthNotice = false;

/**
 * Run a single turn against whichever agent CLI is selected, on that CLI's
 * subscription credentials. Callers get back the agent's final message.
 */
export async function runAgentOnce(prompt: string, opts: AgentCallOptions = {}): Promise<string> {
  const provider = resolveProvider(opts.provider);

  if (!loggedAuthNotice) {
    loggedAuthNotice = true;
    const stripped = strippedKeys(provider);
    console.log(
      `[agents] provider=${provider} auth=subscription` +
        (stripped.length > 0 ? ` (ignoring ${stripped.join(", ")})` : "")
    );
  }

  return provider === "codex" ? runCodexOnce(prompt, opts) : runClaudeOnce(prompt, opts);
}
