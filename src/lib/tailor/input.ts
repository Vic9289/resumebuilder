export type TailorInput =
  | { kind: "url"; url: string }
  | { kind: "text"; text: string }
  | { kind: "blocked"; message: string };

function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return true;
  if (host === "0.0.0.0" || host === "::1") return true;
  return /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(host);
}

export function classifyTailorInput(raw: string): TailorInput {
  const text = raw.trim();
  if (!text) return { kind: "blocked", message: "Paste a job link or description first." };
  if (!/^https?:\/\//i.test(text)) return { kind: "text", text };
  let url: URL;
  try {
    url = new URL(text.split(/\s+/)[0]);
  } catch {
    return { kind: "text", text };
  }
  if (isPrivateHost(url.hostname)) {
    return { kind: "blocked", message: "That address is not a public job posting." };
  }
  if (/(^|\.)linkedin\.com$/i.test(url.hostname)) {
    return {
      kind: "blocked",
      message: "LinkedIn applications are not automated. Paste the job description instead.",
    };
  }
  return { kind: "url", url: url.toString() };
}
