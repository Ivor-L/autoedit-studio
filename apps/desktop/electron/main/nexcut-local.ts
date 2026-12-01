// NexCut content-factory local data owned by Main: the writing-style library under the
// user's Documents folder (written by the writing-dna skill) and the renderer's
// content-factory document (scripts, projects) under the app data directory.
import { randomUUID } from "node:crypto";
import {
  closeSync, existsSync, fsyncSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync,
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
import { getModuleDirectory } from "./module-path";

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

/** Only Main chooses the managed authoring folder. Refuse redirected parent components. */
export function prepareCreatorWorkspace(documentsDir: string): string {
  let folder = documentsDir;
  if (!isPlainDirectory(folder)) throw codedError("Documents folder is unavailable", "FAILED_PRECONDITION");
  for (const name of ["NexCut", "创作空间"]) {
    folder = join(folder, name);
    if (!existsSync(folder)) mkdirSync(folder);
    if (!isPlainDirectory(folder)) throw codedError("Creator workspace must be a plain directory", "PERMISSION_DENIED");
  }
  return folder;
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
  /** Version of the built-in style this profile was seeded from; null for the user's own. */
  builtinVersion: number | null;
}

/** Read profile.json; `null` when it is missing, oversized, malformed, or incomplete. */
function readProfile(styleDir: string): ParsedProfile | null {
  const path = join(styleDir, PROFILE_FILE);
  let stats;
  try { stats = lstatSync(path); } catch { return null; }
  if (!stats.isFile() || stats.size > MAX_PROFILE_BYTES) return null;
  let value: unknown;
  try { value = JSON.parse(readFileSync(path, "utf8")); } catch { return null; }
  const record = value as {
    profile?: Record<string, unknown>; summary?: unknown; updatedAt?: unknown; builtin?: { version?: unknown };
  } | null;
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
    builtinVersion: typeof record?.builtin?.version === "number" ? record.builtin.version : null,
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
      builtin: parsed?.builtinVersion != null,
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

// ---------------------------------------------------------------- built-in styles
// The app ships a few distilled styles (resources/nexcut-styles/*.json: profile only, no samples).
// They are seeded into the user's library as ordinary style folders, so the content factory and
// the writing skill read them like any other style. A style the user deleted is not brought
// back; a seeded profile is refreshed when the app ships a newer version, unless the user has
// re-distilled it (their profile.json no longer carries the `builtin` marker).

export interface BuiltinStyle {
  name: string;
  version: number;
  profile: WritingDnaProfile;
  summary: string;
  sampleCount: number;
}

const BUILTIN_STATE_FILE = "nexcut-builtin-styles.json";

/** Where the shipped styles are: `<resources>/nexcut-styles` when packaged, the source tree otherwise. */
export function resolveBuiltinStylesDir(): string | null {
  const candidates = [
    join(process.resourcesPath || "", "nexcut-styles"),
    join(getModuleDirectory(import.meta.url), "../../resources/nexcut-styles"),
    join(getModuleDirectory(import.meta.url), "../../../resources/nexcut-styles"),
  ];
  return candidates.find(candidate => candidate && existsSync(candidate)) ?? null;
}

/** Read the shipped style files; malformed ones are skipped. */
export function readBuiltinStyles(dir: string | null): BuiltinStyle[] {
  if (!dir || !isPlainDirectory(dir)) return [];
  const styles: BuiltinStyle[] = [];
  for (const file of readdirSync(dir).filter(name => name.endsWith(".json")).sort()) {
    let value: Partial<BuiltinStyle> & { profile?: Record<string, unknown> };
    try { value = JSON.parse(readFileSync(join(dir, file), "utf8")); } catch { continue; }
    let name: string;
    try { name = assertStyleName(value.name); } catch { continue; }
    const fields = value.profile;
    if (!fields || typeof value.version !== "number") continue;
    const profile = {} as WritingDnaProfile;
    if (!WRITING_DNA_FIELDS.every(key => typeof fields[key] === "string" && (profile[key] = (fields[key] as string).trim()))) continue;
    styles.push({
      name,
      version: value.version,
      profile,
      summary: typeof value.summary === "string" ? value.summary.trim() : "",
      sampleCount: typeof value.sampleCount === "number" ? value.sampleCount : 0,
    });
  }
  return styles;
}

function readSeeded(dataDir: string): Record<string, number> {
  try {
    const value = JSON.parse(readFileSync(join(dataDir, BUILTIN_STATE_FILE), "utf8")) as { seeded?: unknown };
    return value.seeded && typeof value.seeded === "object" ? value.seeded as Record<string, number> : {};
  } catch {
    return {};
  }
}

function writeBuiltinProfile(dir: string, style: BuiltinStyle, now: Date): void {
  for (const sub of ["raw", "_meta"]) mkdirSync(join(dir, sub), { recursive: true });
  writeFileAtomic(join(dir, PROFILE_FILE), `${JSON.stringify({
    profile: style.profile,
    summary: style.summary,
    sampleCount: style.sampleCount,
    updatedAt: now.toISOString().slice(0, 10),
    builtin: { version: style.version },
  }, null, 2)}\n`);
}

/** Put the shipped styles into the library (see above). Returns the names written. */
export function seedBuiltinStyles(root: string, dataDir: string, styles: BuiltinStyle[], now = new Date()): string[] {
  if (!styles.length) return [];
  const seeded = readSeeded(dataDir);
  const written: string[] = [];
  for (const style of styles) {
    const dir = join(root, style.name);
    const exists = isPlainDirectory(dir);
    if (!exists && seeded[style.name] !== undefined) continue;             // the user deleted it
    if (exists) {
      const current = readProfile(dir);
      const ours = current?.builtinVersion ?? null;
      if (ours === null || ours >= style.version) {                       // the user's own, or up to date
        seeded[style.name] = Math.max(seeded[style.name] ?? 0, ours ?? style.version);
        continue;
      }
    }
    writeBuiltinProfile(dir, style, now);
    seeded[style.name] = style.version;
    written.push(style.name);
  }
  mkdirSync(dataDir, { recursive: true });
  writeFileAtomic(join(dataDir, BUILTIN_STATE_FILE), JSON.stringify({ seeded }));
  return written;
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

/** Write through a temporary file in the same folder, so a crash never leaves half a file. */
function writeFileAtomic(path: string, text: string): void {
  const temporary = `${path}.${randomUUID()}.tmp`;
  const fd = openSync(temporary, "wx", 0o600);
  try {
    try { writeFileSync(fd, text); fsyncSync(fd); } finally { closeSync(fd); }
    renameSync(temporary, path);
  } catch (error) {
    try { unlinkSync(temporary); } catch { /* already renamed or never written */ }
    throw error;
  }
}

export function saveFactoryDocument(dataDir: string, value: unknown): void {
  const json = serializeFactory(value);
  mkdirSync(dataDir, { recursive: true });
  writeFileAtomic(join(dataDir, FACTORY_FILE), json);
}
