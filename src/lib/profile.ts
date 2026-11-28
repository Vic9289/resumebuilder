import type { ContactInfo } from "@/types/resume";
import type { AppSettings, AppStore, JobBoardRef, Profile, SearchCriteria } from "@/types/builder";

export function emptyContact(): ContactInfo {
  return {
    fullName: "",
    email: "",
    phone: "",
    location: "",
    linkedinUrl: "",
    githubUrl: "",
    portfolioUrl: "",
  };
}

export function emptyProfile(): Profile {
  return {
    contact: emptyContact(),
    summary: "",
    experiences: [],
    education: [],
    skills: [],
    projects: [],
    certifications: [],
    extras: [],
  };
}

export function isProfileEmpty(profile: Profile): boolean {
  return (
    !profile.contact.fullName.trim() &&
    !profile.summary.trim() &&
    profile.experiences.length === 0 &&
    profile.education.length === 0 &&
    profile.projects.length === 0
  );
}

export const DEFAULT_BOARDS: JobBoardRef[] = [
  { source: "greenhouse", token: "stripe" },
  { source: "lever", token: "spotify" },
  { source: "ashby", token: "notion" },
];

export const DEFAULT_CRITERIA: SearchCriteria = {
  titles: ["Software Engineer", "Product Manager"],
  locations: [],
  remote: "any",
  keywords: [],
  boards: DEFAULT_BOARDS,
};

export function defaultSettings(): AppSettings {
  return {
    template: "classic",
    autoApply: false,
    criteria: structuredClone(DEFAULT_CRITERIA),
    profileSource: "empty",
  };
}

export function defaultStore(): AppStore {
  return {
    version: 1,
    profile: emptyProfile(),
    settings: defaultSettings(),
    versions: [],
    applications: [],
    seedApplied: false,
  };
}

export function profileToText(profile: Profile): string {
  const lines: string[] = [];
  const c = profile.contact;
  if (c.fullName) lines.push(c.fullName);
  const contact = [c.email, c.phone, c.location, c.linkedinUrl, c.githubUrl, c.portfolioUrl]
    .map((s) => s.trim())
    .filter(Boolean);
  if (contact.length) lines.push(contact.join(" | "));
  if (profile.summary.trim()) {
    lines.push("", "Summary", profile.summary.trim());
  }
  if (profile.experiences.length) {
    lines.push("", "Experience");
    for (const exp of profile.experiences) {
      lines.push(`${exp.title} — ${exp.company}`.trim());
      const when = [exp.startDate, exp.endDate || "Present"].filter(Boolean).join(" – ");
      if (when) lines.push(when);
      for (const bullet of exp.bullets) lines.push(`• ${bullet}`);
    }
  }
  if (profile.education.length) {
    lines.push("", "Education");
    for (const edu of profile.education) {
      lines.push(`${edu.degree} — ${edu.institution}`.trim());
      if (edu.graduationDate) lines.push(edu.graduationDate);
    }
  }
  if (profile.skills.length) {
    lines.push("", "Skills");
    for (const group of profile.skills) {
      if (group.items.length) lines.push(`${group.label}: ${group.items.join(", ")}`);
    }
  }
  if (profile.projects.length) {
    lines.push("", "Projects");
    for (const project of profile.projects) {
      lines.push(project.name);
      for (const bullet of project.bullets) lines.push(`• ${bullet}`);
    }
  }
  if (profile.certifications.length) {
    lines.push("", "Certifications");
    for (const cert of profile.certifications) lines.push(`• ${cert}`);
  }
  for (const extra of profile.extras) {
    lines.push("", extra.heading);
    for (const entry of extra.entries) {
      if (entry.title) lines.push(entry.title);
      for (const bullet of entry.bullets) lines.push(`• ${bullet}`);
    }
  }
  return lines.join("\n").trim();
}
