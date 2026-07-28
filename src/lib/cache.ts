import { createHash, randomBytes } from "crypto";
import { promises as fs } from "fs";
import * as path from "path";

const CACHE_ROOT = path.join(process.cwd(), ".cache", "resumebuilder");

function hashKey(key: string): string {
  return createHash("sha256").update(key).digest("hex").slice(0, 32);
}

function nsPath(namespace: string, key: string): string {
  return path.join(CACHE_ROOT, namespace, `${hashKey(key)}.json`);
}

async function ensureDir(dir: string): Promise<void> {
  await fs.mkdir(dir, { recursive: true });
}

interface CacheEntry<T> {
  value: T;
  savedAt: number;
}

export async function cacheGet<T>(
  namespace: string,
  key: string,
  ttlMs: number
): Promise<T | null> {
  try {
    const file = nsPath(namespace, key);
    const raw = await fs.readFile(file, "utf-8");
    const entry = JSON.parse(raw) as CacheEntry<T>;
    if (Date.now() - entry.savedAt > ttlMs) return null;
    return entry.value;
  } catch {
    return null;
  }
}

export async function cacheSet<T>(
  namespace: string,
  key: string,
  value: T
): Promise<void> {
  try {
    const file = nsPath(namespace, key);
    await ensureDir(path.dirname(file));
    const entry: CacheEntry<T> = { value, savedAt: Date.now() };
    // Atomic write: write to a unique tmp file then rename. Rename is atomic on POSIX
    // so concurrent writers can't produce a half-written file.
    const tmp = `${file}.${randomBytes(6).toString("hex")}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(entry), "utf-8");
    try {
      await fs.rename(tmp, file);
    } catch (err) {
      await fs.unlink(tmp).catch(() => {});
      throw err;
    }
  } catch {
    // Cache write failure is non-fatal
  }
}

export async function cacheGetOrCompute<T>(
  namespace: string,
  key: string,
  ttlMs: number,
  compute: () => Promise<T>
): Promise<T> {
  const cached = await cacheGet<T>(namespace, key, ttlMs);
  if (cached !== null) return cached;
  const fresh = await compute();
  await cacheSet(namespace, key, fresh);
  return fresh;
}

export const TTL = {
  ONE_HOUR: 60 * 60 * 1000,
  SIX_HOURS: 6 * 60 * 60 * 1000,
  ONE_DAY: 24 * 60 * 60 * 1000,
  THREE_DAYS: 3 * 24 * 60 * 60 * 1000,
};
