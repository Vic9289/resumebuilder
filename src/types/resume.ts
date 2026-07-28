export interface ContactInfo {
  fullName: string;
  email: string;
  phone: string;
  location: string;
  linkedinUrl: string;
  githubUrl: string;
  portfolioUrl: string;
}

export interface Experience {
  id: string;
  company: string;
  title: string;
  location: string;
  startDate: string;
  endDate: string;
  bullets: string[];
  technologies: string[];
}

export interface Education {
  id: string;
  institution: string;
  degree: string;
  location: string;
  graduationDate: string;
  gpa: string;
  honors: string[];
}

export interface Project {
  id: string;
  name: string;
  description: string;
  url: string;
  technologies: string[];
  bullets: string[];
}

export interface SkillCategory {
  label: string;
  items: string[];
}

export interface UserProfile {
  contact: ContactInfo;
  experiences: Experience[];
  education: Education[];
  skills: SkillCategory[];
  projects: Project[];
  certifications: string[];
}

export type RoleType =
  | "software-engineer"
  | "frontend-engineer"
  | "backend-engineer"
  | "fullstack-engineer"
  | "ai-engineer"
  | "product-engineer"
  | "product-manager"
  | "ui-ux-designer";

export interface ResumeRequest {
  companyName: string;
  jobTitle: string;
  jobDescription: string;
}

export interface TailoredExperience {
  originalId: string;
  company: string;
  title: string;
  location: string;
  startDate: string;
  endDate: string;
  bullets: string[];
}

export interface TailoredProject {
  originalId: string;
  name: string;
  url: string;
  technologies: string[];
  bullets: string[];
}

export interface TailoredResume {
  roleType: RoleType;
  companyName: string;
  jobTitle: string;
  summary: string;
  contact: ContactInfo;
  selectedExperiences: TailoredExperience[];
  selectedEducation: Education[];
  selectedProjects: TailoredProject[];
  skills: SkillCategory[];
  certifications: string[];
}

export const ROLE_LABELS: Record<RoleType, string> = {
  "software-engineer": "Software Engineer",
  "frontend-engineer": "Frontend Engineer",
  "backend-engineer": "Backend Engineer",
  "fullstack-engineer": "Fullstack Engineer",
  "ai-engineer": "AI/ML Engineer",
  "product-engineer": "Product Engineer",
  "product-manager": "Product Manager",
  "ui-ux-designer": "UI/UX Designer",
};

export interface CoverLetter {
  roleType: RoleType;
  companyName: string;
  jobTitle: string;
  contactName: string; // "Hiring Manager" if unknown
  paragraphs: string[]; // 3-4 paragraphs
  candidateName: string;
}

export interface CompanyIntel {
  mission: string;
  industry: string;
  stage: string;
  fundingOrRevenue: string;
  currentPriorities: string[];
  recentNews: string[];
  techStack: string[];
  engineeringCulture: string;
  companyValues: string[];
  competitors: string[];
  differentiators: string[];
  rawInsights: string;
  sources: string[];
  confidence: "high" | "medium" | "low";
}

export interface JobResult {
  url: string;
  companyName: string;
  jobTitle: string;
  resumes: TailoredResume[];
  coverLetter: CoverLetter | null;
  errors: string[];
  scrapedJD?: string;
  companyIntel?: CompanyIntel | null;
}

export type RowStatus = "pending" | "scraping" | "generating" | "rendering" | "tightening" | "done" | "error";

export interface ApplicationRow {
  id: string;
  /** "url" if source is an http(s) URL, "jd" if pasted raw text. */
  kind: "url" | "jd";
  /** Raw input: URL or pasted JD text. */
  source: string;
  title: string;
  company: string;
  role: RoleType;
  /** True once the user has manually changed the role; the server will not override it after scraping. Optional for backward compat with batches saved before this field existed. */
  roleLocked?: boolean;
  status: RowStatus;
  /** Most recent progress message for this row. */
  statusDetail: string;
  resume: TailoredResume | null;
  coverLetter: CoverLetter | null;
  errors: string[];
  applied: boolean;
  createdAt: number;
}

export interface ApplicationBatch {
  id: string;
  createdAt: number;
  updatedAt: number;
  rows: ApplicationRow[];
}
