import type { ContactInfo, Education, Experience, Project, SkillCategory } from "./resume";

export type TemplateId = "classic" | "modern";
export type BoardSource = "greenhouse" | "lever" | "ashby";
export type RemoteFilter = "any" | "remote" | "onsite";
export type Workplace = "remote" | "hybrid" | "onsite" | "unknown";
export type LlmMode = "heuristic" | "openai";

export interface ExtraEntry {
  id: string;
  title: string;
  subtitle: string;
  bullets: string[];
}

export interface ExtraSection {
  id: string;
  heading: string;
  entries: ExtraEntry[];
}

export interface Profile {
  contact: ContactInfo;
  summary: string;
  experiences: Experience[];
  education: Education[];
  skills: SkillCategory[];
  projects: Project[];
  certifications: string[];
  extras: ExtraSection[];
}

export interface JobBoardRef {
  source: BoardSource;
  token: string;
}

export interface SearchCriteria {
  titles: string[];
  locations: string[];
  remote: RemoteFilter;
  keywords: string[];
  boards: JobBoardRef[];
}

export interface JobPosting {
  id: string;
  source: BoardSource;
  board: string;
  externalId: string;
  title: string;
  company: string;
  location: string;
  workplace: Workplace;
  url: string;
  applyUrl: string;
  description: string;
  departments: string[];
  updatedAt?: string;
}

export interface ScoredJob {
  job: JobPosting;
  score: number;
  reasons: string[];
}

export interface ResumeVersion {
  id: string;
  label: string;
  template: TemplateId;
  profile: Profile;
  provider: LlmMode | "base";
  jobTitle?: string;
  companyName?: string;
  jobUrl?: string;
  coverLetter?: string | null;
  keywords?: string[];
  notes?: string[];
  createdAt: string;
}

export type ApplicationStatus =
  | "queued"
  | "needs_input"
  | "approved"
  | "rejected"
  | "dry_run"
  | "submitted"
  | "failed";

export interface FieldOption {
  label: string;
  value: string;
}

export type QuestionType = "text" | "textarea" | "select" | "multiselect" | "file" | "boolean";

export interface ScreeningQuestion {
  id: string;
  label: string;
  fieldName: string;
  required: boolean;
  type: QuestionType;
  options?: FieldOption[];
  draft: string;
  answer: string;
  needsUser: boolean;
  reason?: string;
}

export interface PayloadField {
  name: string;
  value: string;
  kind: "text" | "file" | "note";
}

export interface ApplicationPayload {
  dryRun: boolean;
  source: BoardSource;
  method: "POST";
  endpoint: string;
  contentType: string;
  fields: PayloadField[];
  resume: { filename: string; bytes: number; text: string };
  coverLetter: string | null;
  unanswered: string[];
  warnings: string[];
}

export interface ApplicationRecord {
  id: string;
  job: JobPosting;
  status: ApplicationStatus;
  resumeVersionId: string;
  resumeLabel: string;
  coverLetter: string | null;
  questions: ScreeningQuestion[];
  payload: ApplicationPayload | null;
  mode: "review" | "auto";
  createdAt: string;
  updatedAt: string;
  submittedAt?: string;
  error?: string;
  notes: string[];
}

export interface AppSettings {
  template: TemplateId;
  autoApply: boolean;
  criteria: SearchCriteria;
  profileSource: "empty" | "seed" | "import" | "manual";
}

export interface AppStore {
  version: 1;
  profile: Profile;
  settings: AppSettings;
  versions: ResumeVersion[];
  applications: ApplicationRecord[];
  seedApplied: boolean;
}

export interface LlmStatus {
  mode: LlmMode;
  model?: string;
  message: string;
}
