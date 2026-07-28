import { RoleType } from "@/types/resume";

/**
 * Guess RoleType from a job title / company / description blob.
 * Simple keyword pass — falls back to software-engineer. Order matters: more
 * specific roles are checked first (e.g., "AI engineer" before "engineer").
 */
export function guessRole(text: string): RoleType {
  const t = (text || "").toLowerCase();
  if (/\bproduct manager|program manager|\btpm\b|\bpm\b/.test(t)) return "product-manager";
  if (/\bai engineer|\bml engineer|machine learning|\bai\/ml\b/.test(t)) return "ai-engineer";
  if (/\bfrontend|front-end|front end/.test(t)) return "frontend-engineer";
  if (/\bbackend|back-end|back end/.test(t)) return "backend-engineer";
  if (/\bfullstack|full-stack|full stack/.test(t)) return "fullstack-engineer";
  if (/\bproduct engineer/.test(t)) return "product-engineer";
  if (/\bdesigner\b|\bux\b|\bui\/ux\b/.test(t)) return "ui-ux-designer";
  return "software-engineer";
}
