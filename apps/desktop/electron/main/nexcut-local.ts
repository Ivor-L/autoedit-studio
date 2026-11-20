// NexCut content-factory local data owned by Main: the writing-style library under the
// user's Documents folder (written by the writing-dna skill) and the renderer's
// content-factory document (scripts, projects) under the app data directory.
import { randomUUID } from "node:crypto";
import {
  closeSync, fsyncSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync,
  renameSync, unlinkSync, writeFileSync,
} from "node:fs";
import { join } from "node:path";
import {
  WRITING_DNA_FIELDS,
  type NexcutFactoryDocument,
  type NexcutLocalStyle,
  type NexcutLocalStyleProfile,
  type WritingDnaProfile,
} from "@pi-desktop/shared";

const STYLES_SUBPATH = ["NexCut", "写作风格"] as const;
const PROFILE_FILE = "profile.json";
const MAX_PROFILE_BYTES = 256 * 1024;
const FACTORY_FILE = "nexcut-content-factory.json";
const MAX_FACTORY_BYTES = 8 * 1024 * 1024;

function codedError(message: string, errorCode: string): Error {
  return Object.assign(new Error(message), { errorCode });
}

/** Root of the local writing-style library, below the user's Documents folder. */
export function stylesRoot(documentsDir: string): string {
  return join(documentsDir, ...STYLES_SUBPATH);
}

/** A style name is one plain folder name: no separators, no dot names, no control characters. */
export function assertStyleName(name: unknown): string {
  if (typeof name !== "string") throw codedError("Style name must be a string", "INVALID_ARGUMENT");
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 80 || trimmed.startsWith(".")
    || /[\\/\u0000-\u001f]/.test(trimmed)) {
    throw codedError("Invalid style name", "INVALID_ARGUMENT");
  }
  return trimmed;
}

function isPlainDirectory(path: string): boolean {
  try { return lstatSync(path).isDirectory(); } catch { return false; }
}

function countSamples(styleDir: string): number {
  const raw = join(styleDir, "raw");
  if (!isPlainDirectory(raw)) return 0;
  let count = 0;
  for (const entry of readdirSync(raw, { withFileTypes: true })) {
    if (entry.isFile() && !entry.name.startsWith(".")) count += 1;
  }
  return count;
}

interface ParsedProfile {
  profile: WritingDnaProfile;
  summary: string;
  updatedAt: string | null;
}

/** Read profile.json; `null` when it is missing, oversized, malformed, or incomplete. */
function readProfile(styleDir: string): ParsedProfile | null {
  const path = join(styleDir, PROFILE_FILE);
  let stats;
  try { stats = lstatSync(path); } catch { return null; }
  if (!stats.isFile() || stats.size > MAX_PROFILE_BYTES) return null;
  let value: unknown;
  try { value = JSON.parse(readFileSync(path, "utf8")); } catch { return null; }
  const record = value as { profile?: Record<string, unknown>; summary?: unknown; updatedAt?: unknown } | null;
  const fields = record?.profile;
  if (!fields || typeof fields !== "object") return null;
  const profile = {} as WritingDnaProfile;
  for (const key of WRITING_DNA_FIELDS) {
    const text = fields[key];
    if (typeof text !== "string" || !text.trim()) return null;
    profile[key] = text.trim();
  }
  return {
    profile,
    summary: typeof record?.summary === "string" ? record.summary.trim() : "",
    updatedAt: typeof record?.updatedAt === "string" ? record.updatedAt : null,
  };
}

export function listLocalStyles(root: string): NexcutLocalStyle[] {
  if (!isPlainDirectory(root)) return [];
  const styles: NexcutLocalStyle[] = [];
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    // Symlinked folders could point anywhere; only real child folders are styles.
    if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
    const dir = join(root, entry.name);
    const parsed = readProfile(dir);
    styles.push({
      name: entry.name,
      sampleCount: countSamples(dir),
      distilled: parsed !== null,
      summary: parsed?.summary ?? "",
      updatedAt: parsed?.updatedAt ?? null,
    });
  }
  return styles.sort((a, b) => a.name.localeCompare(b.name, "zh-Hans-CN"));
}

export function readLocalStyle(root: string, name: unknown): NexcutLocalStyleProfile {
  const styleName = assertStyleName(name);
  const dir = join(root, styleName);
  if (!isPlainDirectory(dir)) throw codedError(`Style not found: ${styleName}`, "NOT_FOUND");
  const parsed = readProfile(dir);
  if (!parsed) throw codedError(`Style is not distilled yet: ${styleName}`, "FAILED_PRECONDITION");
  return { name: styleName, profile: parsed.profile, summary: parsed.summary, sampleCount: countSamples(dir) };
}

/** The folder to reveal: the library root, or one existing style folder. Creates the root. */
export function styleFolderToReveal(root: string, name?: unknown): string {
  mkdirSync(root, { recursive: true });
  if (name === undefined || name === null || name === "") return root;
  const dir = join(root, assertStyleName(name));
  if (!isPlainDirectory(dir)) throw codedError("Style not found", "NOT_FOUND");
  return dir;
}

const MAX_SAMPLE_CHARS = 200_000;

/** Create a style folder with the corpus layout the writing-dna skill expects. Idempotent. */
export function createLocalStyle(root: string, name: unknown): string {
  const styleName = assertStyleName(name);
  const dir = join(root, styleName);
  for (const sub of ["raw", "_meta"]) mkdirSync(join(dir, sub), { recursive: true });
  if (!isPlainDirectory(dir)) throw codedError("Style folder is not a plain directory", "FAILED_PRECONDITION");
  return styleName;
}

/**
 * Save pasted text as one sample in raw/. The file name follows the skill's
 * `YYYY-MM-DD 类型 标题-来源.md` convention; an existing file is never overwritten.
 */
export function addLocalStyleText(root: string, name: unknown, title: unknown, text: unknown, now = new Date()): string {
  const styleName = assertStyleName(name);
  const dir = join(root, styleName, "raw");
  if (!isPlainDirectory(dir)) throw codedError("Style not found", "NOT_FOUND");
  if (typeof text !== "string" || [...text.trim()].length < 80) {
    throw codedError("A sample needs at least 80 characters", "INVALID_ARGUMENT");
  }
  if ([...text].length > MAX_SAMPLE_CHARS) throw codedError("Sample is too long", "INVALID_ARGUMENT");
  const cleanTitle = (typeof title === "string" ? title : "").replace(/[\\/:\u0000-\u001f]/g, " ").trim().slice(0, 40) || "粘贴文本";
  const date = now.toISOString().slice(0, 10);
  const base = `${date} 粘贴 ${cleanTitle}-手动`;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const file = join(dir, `${attempt ? `${base} ${attempt + 1}` : base}.md`);
    try {
      const fd = openSync(file, "wx", 0o600);
      try { writeFileSync(fd, `${text.trim()}\n`); } finally { closeSync(fd); }
      return file.slice(dir.length + 1);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    }
  }
  throw codedError("Too many samples with the same title", "FAILED_PRECONDITION");
}

function serializeFactory(value: unknown): string {
  const version = (value as { version?: unknown } | null)?.version;
  if (!value || typeof value !== "object" || Array.isArray(value)
    || typeof version !== "number" || !Number.isInteger(version) || version < 1) {
    throw codedError("Invalid content factory document", "INVALID_ARGUMENT");
  }
  const json = JSON.stringify(value);
  if (Buffer.byteLength(json) > MAX_FACTORY_BYTES) {
    throw codedError("Content factory document exceeds the size limit", "INVALID_ARGUMENT");
  }
  return json;
}

export function loadFactoryDocument(dataDir: string): NexcutFactoryDocument | null {
  let raw: string;
  try { raw = readFileSync(join(dataDir, FACTORY_FILE), "utf8"); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
  // A damaged file is surfaced, not silently replaced by an empty document.
  const value: unknown = JSON.parse(raw);
  serializeFactory(value);
  return value as NexcutFactoryDocument;
}

export function saveFactoryDocument(dataDir: string, value: unknown): void {
  const json = serializeFactory(value);
  mkdirSync(dataDir, { recursive: true });
  const temporary = join(dataDir, `.nexcut-factory-${randomUUID()}.tmp`);
  const fd = openSync(temporary, "wx", 0o600);
  try {
    try { writeFileSync(fd, json); fsyncSync(fd); } finally { closeSync(fd); }
    renameSync(temporary, join(dataDir, FACTORY_FILE));
  } catch (error) {
    try { unlinkSync(temporary); } catch { /* already renamed or never written */ }
    throw error;
  }
}
