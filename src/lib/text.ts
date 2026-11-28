export function decodeHtml(input: string): string {
  return input
    .replace(/&amp;/gi, "&")
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (full, n) => {
      const code = Number(n);
      return Number.isFinite(code) ? String.fromCodePoint(code) : full;
    });
}

export function htmlToText(html: string): string {
  const decoded = decodeHtml(html || "");
  return decoded
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h1|h2|h3|li|tr)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export function safeFilename(value: string): string {
  const cleaned = (value || "resume").replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 80);
  return cleaned || "resume";
}

export function uid(prefix = "id"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function splitName(fullName: string): { first: string; last: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { first: "", last: "" };
  if (parts.length === 1) return { first: parts[0], last: "" };
  return { first: parts[0], last: parts.slice(1).join(" ") };
}

export function companyFromToken(token: string): string {
  return token
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

const STOP = new Set([
  "the", "and", "for", "with", "you", "our", "your", "this", "that", "from", "are", "was",
  "job", "role", "you", "will", "have", "has", "been", "who", "what", "when", "where",
  "into", "about", "their", "they", "them", "than", "then", "also", "able", "using",
  "use", "used", "work", "working", "team", "teams", "experience", "experienced",
  "including", "across", "within", "other", "such", "more", "most", "over", "under",
  "per", "via", "not", "but", "can", "all", "any", "new", "our", "we", "us",
]);

export function tokens(text: string): string[] {
  return (text || "")
    .toLowerCase()
    .replace(/[^a-z0-9+#.\s-]/g, " ")
    .split(/[\s/|,;:]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !STOP.has(t));
}

export function topKeywords(text: string, limit = 24): string[] {
  const counts = new Map<string, number>();
  for (const token of tokens(text)) {
    counts.set(token, (counts.get(token) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([token]) => token);
}

export function clampText(text: string, max = 20000): string {
  const value = text || "";
  return value.length > max ? value.slice(0, max) : value;
}
