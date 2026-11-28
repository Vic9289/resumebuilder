import type { Education, Experience, Project, SkillCategory } from "@/types/resume";
import type { ExtraSection, Profile } from "@/types/builder";
import { emptyProfile } from "@/lib/profile";

export interface TextItem {
  str: string;
  x: number;
  y: number;
  width: number;
}

const MONTH =
  "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const POINT = `(?:${MONTH}\\.?\\s+\\d{4}|${MONTH}\\.?|\\d{4})`;
const RANGE_RE = new RegExp(`${POINT}\\s*[-–—]\\s*(?:${POINT}|present|current)`, "i");
const GRAD_RE = /grad(?:uation)?\s*date\s*:\s*(.+)$/i;
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_RE = /(?:\+\d{1,3}[\s.-]*)?\(?\d{3}\)?[\s.-]*\d{3}[\s.-]*\d{4}/;
const LINKEDIN_RE = /(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/\s*[A-Za-z0-9_-]+/i;
const GITHUB_RE = /(?:https?:\/\/)?(?:www\.)?github\.com\/[A-Za-z0-9_-]+/i;

const HEADINGS: Record<string, string> = {
  summary: "summary",
  profile: "summary",
  "professional summary": "summary",
  education: "education",
  "work experience": "experience",
  experience: "experience",
  "professional experience": "experience",
  employment: "experience",
  projects: "projects",
  "personal projects": "projects",
  skills: "skills",
  "technical skills": "skills",
  activities: "activities",
  leadership: "activities",
  "leadership & activities": "activities",
  achievements: "achievements",
  awards: "achievements",
  honors: "achievements",
  certifications: "certifications",
  certificates: "certifications",
};

const TECH = [
  "TypeScript",
  "JavaScript",
  "Python",
  "Java",
  "Kotlin",
  "Swift",
  "Ruby",
  "Rust",
  "C++",
  "SQL",
  "React",
  "Node",
  "Terraform",
  "Flutter",
  "Dart",
  "LibGDX",
  "Docker",
  "Kubernetes",
  "AWS",
  "GCP",
  "Azure",
  "GraphQL",
  "PostgreSQL",
  "MongoDB",
  "Figma",
  "GitHub",
];

export function linesFromItems(items: TextItem[]): string[] {
  const rows = new Map<number, TextItem[]>();
  for (const item of items) {
    if (!item.str) continue;
    let key = Math.round(item.y);
    for (const existing of rows.keys()) {
      if (Math.abs(existing - item.y) <= 2) {
        key = existing;
        break;
      }
    }
    const row = rows.get(key);
    if (row) row.push(item);
    else rows.set(key, [item]);
  }
  const lines: string[] = [];
  for (const y of [...rows.keys()].sort((a, b) => b - a)) {
    const parts = rows.get(y)!.slice().sort((a, b) => a.x - b.x);
    let line = "";
    let cursor = -Infinity;
    for (const part of parts) {
      if (line) {
        const gap = part.x - cursor;
        if (gap > 36) line += " | ";
        else if (gap > 1.2 && !line.endsWith(" ") && !part.str.startsWith(" ")) line += " ";
      }
      line += part.str;
      cursor = part.x + (part.width || Math.max(part.str.length * 4, 1));
    }
    const cleaned = line.replace(/[ \t]+/g, " ").trim();
    if (cleaned) lines.push(cleaned);
  }
  return lines;
}

function sectionOf(line: string): string | null {
  const key = line.trim().replace(/[:.]+$/g, "").toLowerCase();
  if (key.length > 40) return null;
  return HEADINGS[key] ?? null;
}

function isBullet(line: string): boolean {
  return /^[•●▪◦]/.test(line) || /^[-–—]\s+\S/.test(line) || /^\*\s+\S/.test(line);
}

function stripBullet(line: string): string {
  return line.replace(/^[•●▪◦*\-–—]+\s*\|?\s*/, "").trim();
}

function isRoleHeader(line: string): boolean {
  if (isBullet(line) || /coursework/i.test(line)) return false;
  return RANGE_RE.test(line) || GRAD_RE.test(line);
}

function splitHeader(line: string): { left: string; right: string } {
  const grad = line.match(/^(.*?)(?:\s*[|—–-]\s*)?grad(?:uation)?\s*date\s*:\s*(.+)$/i);
  if (grad) {
    return { left: grad[1].replace(/[\s|—–-]+$/g, "").trim(), right: grad[2].trim() };
  }
  const range = line.match(RANGE_RE);
  if (range && range.index !== undefined) {
    const left = line.slice(0, range.index).replace(/[\s|—–-]+$/g, "").trim();
    return { left, right: range[0].trim() };
  }
  if (line.includes("|")) {
    const [left, ...rest] = line.split("|");
    return { left: left.trim(), right: rest.join("|").trim() };
  }
  return { left: line.trim(), right: "" };
}

function splitRange(value: string): { start: string; end: string } {
  const match = value.match(new RegExp(`^(${POINT})\\s*[-–—]\\s*(${POINT}|present|current)$`, "i"));
  if (!match) return { start: value.trim(), end: "" };
  return { start: match[1].trim(), end: match[2].trim() };
}

function pullGpa(line: string): { line: string; gpa: string } {
  const match = line.match(/GPA[:\s]*([0-9.]+(?:\s*\/\s*[0-9.]+)?)/i);
  if (!match) return { line: line.trim(), gpa: "" };
  const next = line
    .replace(match[0], "")
    .replace(/\s+[-–—|]\s*$/g, "")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+-\s*$/g, "")
    .trim();
  return { line: next.replace(/[-–—|]\s*$/g, "").trim(), gpa: match[1].replace(/\s+/g, "") };
}

const SMALL_WORDS = new Set(["of", "and", "the", "a", "an", "for", "to", "in", "on", "at", "&"]);

function looksLikeEntryTitle(line: string): boolean {
  if (line.length > 64 || /[,:;]/.test(line)) return false;
  if (/^(and|or|with|to|for|of|the|a|an)\b/i.test(line)) return false;
  const words = line.split(/\s+/).filter(Boolean);
  if (words.length < 2) return false;
  return words.every((word) => SMALL_WORDS.has(word.toLowerCase()) || /^[A-Z0-9&]/.test(word));
}

function appendWrap(bullets: string[], line: string, allowNewTitle = false) {
  if (!bullets.length) return false;
  if (allowNewTitle && looksLikeEntryTitle(line)) return false;
  const prev = bullets[bullets.length - 1];
  const shortTitle = line.length <= 42 && !/[.,:;]$/.test(line);
  if (/[.!?]$/.test(prev) && shortTitle) return false;
  bullets[bullets.length - 1] = `${prev} ${line}`.replace(/\s+/g, " ").trim();
  return true;
}

function peelTrailingTech(line: string): { name: string; technologies: string[] } {
  const ordered = [...TECH].sort((a, b) => b.length - a.length);
  for (const tech of ordered) {
    const re = new RegExp(`\\s+${tech.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, tech.length <= 3 ? "" : "i");
    if (!re.test(line)) continue;
    const name = line.replace(re, "").trim();
    if (name) return { name, technologies: [tech] };
  }
  return { name: line, technologies: [] };
}

function parseExperience(lines: string[]): Experience[] {
  const entries: Experience[] = [];
  let current: Experience | null = null;
  const flush = () => {
    if (current && (current.company || current.title || current.bullets.length)) entries.push(current);
    current = null;
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (isBullet(line)) {
      if (!current) {
        current = blankExperience(entries.length + 1);
      }
      current.bullets.push(stripBullet(line));
      continue;
    }
    if (isRoleHeader(line)) {
      flush();
      const { left, right } = splitHeader(line);
      const dates = splitRange(right);
      current = blankExperience(entries.length + 1);
      current.company = left;
      current.startDate = dates.start;
      current.endDate = dates.end;
      continue;
    }
    if (current && !current.title) {
      current.title = line;
      continue;
    }
    if (current && current.bullets.length && appendWrap(current.bullets, line)) continue;
    if (current && current.title) {
      current.title = `${current.title} ${line}`.trim();
    }
  }
  flush();
  return entries;
}

function blankExperience(n: number): Experience {
  return {
    id: `exp-${n}`,
    company: "",
    title: "",
    location: "",
    startDate: "",
    endDate: "",
    bullets: [],
    technologies: [],
  };
}

function parseEducation(lines: string[]): Education[] {
  const entries: Education[] = [];
  let current: Education | null = null;
  const flush = () => {
    if (current && (current.institution || current.degree)) entries.push(current);
    current = null;
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (isRoleHeader(line)) {
      flush();
      const { left, right } = splitHeader(line);
      current = {
        id: `edu-${entries.length + 1}`,
        institution: left,
        degree: "",
        location: "",
        graduationDate: GRAD_RE.test(line) ? right : splitRange(right).end || right,
        gpa: "",
        honors: [],
      };
      if (!GRAD_RE.test(line)) {
        const dates = splitRange(right);
        current.graduationDate = dates.end || dates.start;
      }
      continue;
    }
    if (!current) continue;
    if (!current.degree && !isBullet(line)) {
      const gpa = pullGpa(line);
      current.degree = gpa.line;
      current.gpa = gpa.gpa;
      continue;
    }
    const text = isBullet(line) ? stripBullet(line) : line;
    if (current.honors.length && !isBullet(line)) {
      current.honors[current.honors.length - 1] = `${current.honors[current.honors.length - 1]} ${text}`.replace(/\s+/g, " ").trim();
    } else if (text) {
      current.honors.push(text);
    }
  }
  flush();
  return entries;
}

function parseProjects(lines: string[]): Project[] {
  const projects: Project[] = [];
  let current: Project | null = null;
  const flush = () => {
    if (current && (current.name || current.bullets.length)) projects.push(current);
    current = null;
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (isBullet(line)) {
      if (!current) current = blankProject(projects.length + 1, "Project");
      current.bullets.push(stripBullet(line));
      continue;
    }
    if (current?.bullets.length && appendWrap(current.bullets, line, true)) continue;
    flush();
    const { left, right } = splitHeader(line);
    let name = left || line;
    let technologies: string[] = [];
    if (right && !RANGE_RE.test(right)) {
      technologies = right.split(/[,/]| and /i).map((t) => t.trim()).filter(Boolean);
    } else if (!right) {
      const peeled = peelTrailingTech(name);
      name = peeled.name;
      technologies = peeled.technologies;
    }
    current = blankProject(projects.length + 1, name);
    current.technologies = technologies;
    const url = line.match(/https?:\/\/\S+/);
    if (url) current.url = url[0];
  }
  flush();
  return projects;
}

function blankProject(n: number, name: string): Project {
  return { id: `proj-${n}`, name, description: "", url: "", technologies: [], bullets: [] };
}

function parseSkills(lines: string[]): SkillCategory[] {
  const groups: SkillCategory[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || isBullet(line) && !line.includes(":")) {
      const items = stripBullet(line).split(/[,•]/).map((s) => s.trim()).filter(Boolean);
      if (items.length) groups.push({ label: "Skills", items });
      continue;
    }
    const cleaned = isBullet(line) ? stripBullet(line) : line;
    const [label, rest] = cleaned.includes(":") ? splitOnce(cleaned, ":") : ["Skills", cleaned];
    const items = rest.split(/[,•]/).map((s) => s.trim()).filter(Boolean);
    if (items.length) groups.push({ label: label.trim() || "Skills", items });
  }
  return groups;
}

function splitOnce(value: string, sep: string): [string, string] {
  const i = value.indexOf(sep);
  return [value.slice(0, i), value.slice(i + sep.length)];
}

function parseAchievements(lines: string[]): string[] {
  const items: string[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (isBullet(line)) items.push(stripBullet(line));
    else if (items.length && !/[.!?]$/.test(items[items.length - 1])) {
      items[items.length - 1] = `${items[items.length - 1]} ${line}`.replace(/\s+/g, " ").trim();
    } else items.push(line);
  }
  return items;
}

function parseActivities(lines: string[]): ExtraSection {
  const entries: ExtraSection["entries"] = [];
  let current: ExtraSection["entries"][number] | null = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (isBullet(line)) {
      if (!current) {
        current = { id: `act-${entries.length + 1}`, title: "Activity", subtitle: "", bullets: [] };
      }
      current.bullets.push(stripBullet(line));
      continue;
    }
    if (current?.bullets.length && appendWrap(current.bullets, line, true)) continue;
    if (current) entries.push(current);
    current = { id: `act-${entries.length + 1}`, title: line, subtitle: "", bullets: [] };
  }
  if (current) entries.push(current);
  return { id: "activities", heading: "Activities", entries };
}

function inferTech(text: string): SkillCategory | null {
  const found: string[] = [];
  for (const tech of TECH) {
    const flags = tech.length <= 3 ? "" : "i";
    const re = new RegExp(`\\b${tech.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, flags);
    if (re.test(text)) found.push(tech);
  }
  return found.length ? { label: "Tools", items: found } : null;
}

function cleanUrl(raw: string): string {
  const compact = raw.replace(/\s+/g, "");
  if (/^https?:\/\//i.test(compact)) return compact;
  return `https://${compact}`;
}

function parseHeader(lines: string[], profile: Profile) {
  const blob = lines.join("\n");
  const email = blob.match(EMAIL_RE);
  if (email) profile.contact.email = email[0];
  const phone = blob.match(PHONE_RE);
  if (phone) profile.contact.phone = phone[0].trim();
  const linkedin = blob.match(LINKEDIN_RE);
  if (linkedin) profile.contact.linkedinUrl = cleanUrl(linkedin[0]);
  const github = blob.match(GITHUB_RE);
  if (github) profile.contact.githubUrl = cleanUrl(github[0]);
  const first = lines.find((line) => line.trim());
  if (!first) return;
  const name = first
    .replace(EMAIL_RE, "")
    .replace(/email\s*:/i, "")
    .replace(/mobile\s*:/i, "")
    .replace(/phone\s*:/i, "")
    .replace(PHONE_RE, "")
    .replace(/[|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (name && !/@/.test(name)) profile.contact.fullName = name;
}

export function parseResumeText(input: string): { profile: Profile; warnings: string[] } {
  const profile = emptyProfile();
  const warnings: string[] = [];
  const lines = input.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const sections = new Map<string, string[]>();
  let current = "header";
  sections.set(current, []);
  for (const line of lines) {
    const next = sectionOf(line);
    if (next) {
      current = next;
      if (!sections.has(current)) sections.set(current, []);
      continue;
    }
    sections.get(current)?.push(line);
  }
  parseHeader(sections.get("header") || [], profile);
  const summary = (sections.get("summary") || []).join(" ").replace(/\s+/g, " ").trim();
  if (summary) profile.summary = summary;
  profile.education = parseEducation(sections.get("education") || []);
  profile.experiences = parseExperience(sections.get("experience") || []);
  profile.projects = parseProjects(sections.get("projects") || []);
  profile.skills = parseSkills(sections.get("skills") || []);
  profile.certifications = [
    ...parseAchievements(sections.get("certifications") || []),
    ...parseAchievements(sections.get("achievements") || []),
  ];
  if (sections.has("activities")) profile.extras = [parseActivities(sections.get("activities") || [])];
  if (!profile.skills.length) {
    const inferred = inferTech(input);
    if (inferred) profile.skills = [inferred];
  }
  if (!profile.contact.fullName) warnings.push("No name detected. Add it in the editor.");
  if (!profile.experiences.length && !profile.education.length) {
    warnings.push("No experience or education sections detected. You can still edit every field.");
  }
  return { profile, warnings };
}
