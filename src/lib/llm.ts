import type { LlmStatus } from "@/types/builder";

export function llmStatus(): LlmStatus {
  const requested = (process.env.LLM_PROVIDER || "").trim().toLowerCase();
  const key = (process.env.OPENAI_API_KEY || "").trim();
  const model = (process.env.OPENAI_MODEL || "gpt-4o-mini").trim();
  if (requested === "heuristic" || !key) {
    return {
      mode: "heuristic",
      message: key
        ? "LLM_PROVIDER=heuristic, so tailoring stays on this machine."
        : "No OPENAI_API_KEY is set. Tailoring uses local keyword matching and does not call an LLM.",
    };
  }
  if (requested && requested !== "openai") {
    return {
      mode: "heuristic",
      message: `LLM_PROVIDER=${requested} is not used for tailoring. Set LLM_PROVIDER=openai with OPENAI_API_KEY, or leave it unset. The batch page still uses AGENT_PROVIDER for Claude or Codex.`,
    };
  }
  return {
    mode: "openai",
    model,
    message: `Using OpenAI (${model}). If a request fails, tailoring falls back to local keyword matching.`,
  };
}

export function liveApplyEnabled(): boolean {
  const value = (process.env.AUTO_APPLY_LIVE || "").trim().toLowerCase();
  return value === "1" || value === "true" || value === "yes";
}

export function openAiConfig(): { key: string; model: string; baseUrl: string } | null {
  const status = llmStatus();
  const key = (process.env.OPENAI_API_KEY || "").trim();
  if (status.mode !== "openai" || !key) return null;
  const baseUrl = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  return { key, model: status.model || "gpt-4o-mini", baseUrl };
}
