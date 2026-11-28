import { promises as fs } from "fs";
import path from "path";
import type { AppStore, Profile, SearchCriteria, TemplateId } from "@/types/builder";
import { defaultSettings, defaultStore, emptyProfile, isProfileEmpty } from "@/lib/profile";
import { importResumeBuffer } from "@/lib/import/extract-text";

let queue: Promise<unknown> = Promise.resolve();

export function dataDir(): string {
  return process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(process.cwd(), ".data");
}

function storeFile(): string {
  return path.join(dataDir(), "store.json");
}

export function seedResumePath(): string {
  return process.env.RESUME_SEED_PATH
    ? path.resolve(process.env.RESUME_SEED_PATH)
    : path.join(dataDir(), "seed-resume.pdf");
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function normalizeProfile(value: Partial<Profile> | undefined): Profile {
  const base = emptyProfile();
  if (!value) return base;
  return {
    contact: { ...base.contact, ...(value.contact || {}) },
    summary: asString(value.summary),
    experiences: Array.isArray(value.experiences) ? value.experiences : [],
    education: Array.isArray(value.education) ? value.education : [],
    skills: Array.isArray(value.skills) ? value.skills : [],
    projects: Array.isArray(value.projects) ? value.projects : [],
    certifications: Array.isArray(value.certifications) ? value.certifications : [],
    extras: Array.isArray(value.extras) ? value.extras : [],
  };
}

function normalizeStore(raw: Partial<AppStore> | null): AppStore {
  const base = defaultStore();
  if (!raw || raw.version !== 1) return base;
  const settings = raw.settings || defaultSettings();
  const criteria = settings.criteria;
  return {
    version: 1,
    profile: normalizeProfile(raw.profile),
    settings: {
      template: settings.template === "modern" ? "modern" : "classic",
      autoApply: Boolean(settings.autoApply),
      profileSource: settings.profileSource || "empty",
      criteria: {
        titles: arrayOfStrings(criteria?.titles),
        locations: arrayOfStrings(criteria?.locations),
        remote: criteria?.remote === "remote" || criteria?.remote === "onsite" ? criteria.remote : "any",
        keywords: arrayOfStrings(criteria?.keywords),
        boards: Array.isArray(criteria?.boards)
          ? criteria.boards.filter((b) => b && (b.source === "greenhouse" || b.source === "lever" || b.source === "ashby") && typeof b.token === "string")
          : base.settings.criteria.boards,
      },
    },
    versions: Array.isArray(raw.versions) ? raw.versions : [],
    applications: Array.isArray(raw.applications) ? raw.applications : [],
    seedApplied: Boolean(raw.seedApplied),
  };
}

function arrayOfStrings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

async function loadFromDisk(): Promise<AppStore> {
  try {
    const raw = await fs.readFile(storeFile(), "utf8");
    return normalizeStore(JSON.parse(raw) as AppStore);
  } catch {
    return defaultStore();
  }
}

async function writeStore(store: AppStore): Promise<void> {
  const dir = dataDir();
  await fs.mkdir(dir, { recursive: true });
  const tmp = `${storeFile()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(store), "utf8");
  await fs.rename(tmp, storeFile());
}

async function maybeSeed(store: AppStore): Promise<void> {
  if (store.seedApplied || !isProfileEmpty(store.profile)) return;
  const seedPath = seedResumePath();
  try {
    await fs.access(seedPath);
  } catch {
    return;
  }
  store.seedApplied = true;
  try {
    const buffer = await fs.readFile(seedPath);
    const { profile } = await importResumeBuffer(path.basename(seedPath), buffer);
    if (!isProfileEmpty(profile)) {
      store.profile = profile;
      store.settings.profileSource = "seed";
    }
  } catch (err) {
    console.error("Seed resume import failed:", err instanceof Error ? err.message : err);
  }
}

export async function updateStore<T>(fn: (store: AppStore) => T | Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const store = await loadFromDisk();
    await maybeSeed(store);
    const result = await fn(store);
    await writeStore(store);
    return result;
  });
  queue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

export function parseBoardLines(text: string): SearchCriteria["boards"] {
  return text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [source, token] = line.split(":");
      if (source !== "greenhouse" && source !== "lever" && source !== "ashby") return null;
      if (!token?.trim()) return null;
      return { source, token: token.trim() };
    })
    .filter((item): item is SearchCriteria["boards"][number] => Boolean(item));
}

export function isTemplate(value: unknown): value is TemplateId {
  return value === "classic" || value === "modern";
}
