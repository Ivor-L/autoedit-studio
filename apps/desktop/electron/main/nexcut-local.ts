// NexCut content-factory local data owned by Main: the writing-style library under the
// user's Documents folder (written by the writing-dna skill) and the renderer's
// content-factory document (scripts, projects) under the app data directory.
import { randomUUID } from "node:crypto";
import { constants, type Stats } from "node:fs";
import { link, lstat, mkdir, open, readdir, rename, unlink } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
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
export async function prepareCreatorWorkspace(documentsDir: string): Promise<string> {
  return queueLocalOperation(join(documentsDir, "NexCut", "创作空间"), async () => {
    let folder = documentsDir;
    if (!await isPlainDirectory(folder)) throw codedError("Documents folder is unavailable", "FAILED_PRECONDITION");
    for (const name of ["NexCut", "创作空间"]) {
      folder = join(folder, name);
      await plainLocalDirectory(folder, true);
    }
    return folder;
  });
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

// Shared by the local library and learning lifecycle. Queue reads as well as writes:
// a read invoked after a mutation must observe it, even before its promise settles.
const operations = new Map<string, Promise<void>>();
export function queueLocalOperation<T>(path: string, operation: () => Promise<T>): Promise<T> {
  const key = resolve(path);
  const result = (operations.get(key) ?? Promise.resolve()).then(operation);
  const settled = result.then(() => {}, () => {});
  operations.set(key, settled);
  void settled.then(() => { if (operations.get(key) === settled) operations.delete(key); });
  return result;
}

export async function plainLocalDirectory(path: string, create = false): Promise<void> {
  let stat;
  try { stat = await lstat(path); }
  catch (error) {
    if (!create || (error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    const parent = dirname(path);
    await plainLocalDirectory(parent, true);
    try { await mkdir(path, { mode: 0o700 }); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error; }
    stat = await lstat(path);
  }
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw codedError("Style path is not a plain directory", "PERMISSION_DENIED");
}

export async function safeLocalFile(path: string, maxBytes: number): Promise<Stats | null> {
  let stat;
  try { stat = await lstat(path); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return null; throw error; }
  if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1) {
    throw codedError("Style file is not a plain file (linked files are not permitted)", "PERMISSION_DENIED");
  }
  if (stat.size > maxBytes) throw codedError("Style file exceeds the size limit", "FAILED_PRECONDITION");
  return stat;
}

/** Open without following links, validate the opened inode, and bound reads even if a file grows. */
export async function readLocalFile(path: string, maxBytes: number): Promise<string | null> {
  const before = await safeLocalFile(path, maxBytes);
  if (!before) return null;
  await plainLocalDirectory(dirname(path));
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.nlink !== 1 || stat.dev !== before.dev || stat.ino !== before.ino) {
      throw codedError("Style file changed while opening", "PERMISSION_DENIED");
    }
    if (stat.size > maxBytes) throw codedError("Style file exceeds the size limit", "FAILED_PRECONDITION");
    const chunks: Buffer[] = [];
    let size = 0;
    while (size <= maxBytes) {
      const buffer = Buffer.allocUnsafe(Math.min(64 * 1024, maxBytes + 1 - size));
      const { bytesRead } = await file.read(buffer, 0, buffer.length, null);
      if (!bytesRead) break;
      chunks.push(buffer.subarray(0, bytesRead)); size += bytesRead;
    }
    if (size > maxBytes) throw codedError("Style file exceeds the size limit", "FAILED_PRECONDITION");
    return Buffer.concat(chunks, size).toString("utf8");
  } finally { await file.close(); }
}

/** Flush a private sibling before publishing; never truncate or follow an existing destination. */
export async function writeLocalFileAtomic(path: string, text: string, maxBytes: number, exclusive = false): Promise<void> {
  if (Buffer.byteLength(text) > maxBytes) throw codedError("Style state exceeds the size limit", "INVALID_ARGUMENT");
  await plainLocalDirectory(dirname(path));
  if (!exclusive) await safeLocalFile(path, maxBytes);
  const temporary = `${path}.${randomUUID()}.tmp`;
  const file = await open(temporary, "wx", 0o600);
  try {
    try { await file.writeFile(text); await file.sync(); } finally { await file.close(); }
    await plainLocalDirectory(dirname(path));
    if (exclusive) await link(temporary, path);
    else { await safeLocalFile(path, maxBytes); await rename(temporary, path); }
  } finally { await unlink(temporary).catch(error => { if (error.code !== "ENOENT") throw error; }); }
}

async function isPlainDirectory(path: string): Promise<boolean> {
  try { await plainLocalDirectory(path); return true; } catch { return false; }
}

async function countSamples(styleDir: string): Promise<number> {
  const raw = join(styleDir, "raw");
  if (!await isPlainDirectory(raw)) return 0;
  let count = 0;
  for (const entry of await readdir(raw, { withFileTypes: true })) {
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
async function readProfile(styleDir: string): Promise<ParsedProfile | null> {
  const path = join(styleDir, PROFILE_FILE);
  let value: unknown;
  try {
    const raw = await readLocalFile(path, MAX_PROFILE_BYTES);
    if (raw === null) return null;
    value = JSON.parse(raw);
  } catch { return null; }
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

export async function listLocalStyles(root: string): Promise<NexcutLocalStyle[]> {
  // Include creations already invoked, before enumerating directories. Different styles stay independent.
  await Promise.all([...operations].filter(([path]) => dirname(path) === resolve(root)).map(([, pending]) => pending));
  if (!await isPlainDirectory(root) || !await isPlainDirectory(dirname(root))) return [];
  const styles = await Promise.all((await readdir(root, { withFileTypes: true }))
    .filter(entry => entry.isDirectory() && !entry.name.startsWith("."))
    .map(entry => {
      const dir = join(root, entry.name);
      return queueLocalOperation(dir, async (): Promise<NexcutLocalStyle> => {
        await plainLocalDirectory(dir);
        const parsed = await readProfile(dir);
        return { name: entry.name, sampleCount: await countSamples(dir), distilled: parsed !== null,
          summary: parsed?.summary ?? "", updatedAt: parsed?.updatedAt ?? null, builtin: parsed?.builtinVersion != null };
      });
    }));
  return styles.sort((a, b) => a.name.localeCompare(b.name, "zh-Hans-CN"));
}

export async function readLocalStyle(root: string, name: unknown): Promise<NexcutLocalStyleProfile> {
  const styleName = assertStyleName(name);
  const dir = join(root, styleName);
  return queueLocalOperation(dir, async () => {
    if (!await isPlainDirectory(root)) throw codedError(`Style not found: ${styleName}`, "NOT_FOUND");
    await plainLocalDirectory(dirname(root));
    if (!await isPlainDirectory(dir)) throw codedError(`Style not found: ${styleName}`, "NOT_FOUND");
    const parsed = await readProfile(dir);
    if (!parsed) throw codedError(`Style is not distilled yet: ${styleName}`, "FAILED_PRECONDITION");
    return { name: styleName, profile: parsed.profile, summary: parsed.summary, sampleCount: await countSamples(dir) };
  });
}

/** The folder to reveal: the library root, or one existing style folder. Creates the root. */
export async function styleFolderToReveal(root: string, name?: unknown): Promise<string> {
  const styleName = name === undefined || name === null || name === "" ? null : assertStyleName(name);
  return queueLocalOperation(styleName ? join(root, styleName) : root, async () => {
    await plainLocalDirectory(root, true); await plainLocalDirectory(dirname(root));
    if (styleName === null) return root;
    const dir = join(root, styleName);
    if (!await isPlainDirectory(dir)) throw codedError("Style not found", "NOT_FOUND");
    return dir;
  });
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
export async function resolveBuiltinStylesDir(): Promise<string | null> {
  const candidates = [
    join(process.resourcesPath || "", "nexcut-styles"),
    join(getModuleDirectory(import.meta.url), "../../resources/nexcut-styles"),
    join(getModuleDirectory(import.meta.url), "../../../resources/nexcut-styles"),
  ];
  for (const candidate of candidates) if (candidate && await isPlainDirectory(candidate)) return candidate;
  return null;
}

/** Read the shipped style files; malformed ones are skipped. */
export async function readBuiltinStyles(dir: string | null): Promise<BuiltinStyle[]> {
  if (!dir || !await isPlainDirectory(dir)) return [];
  const styles: BuiltinStyle[] = [];
  for (const file of (await readdir(dir)).filter(name => name.endsWith(".json")).sort()) {
    let value: Partial<BuiltinStyle> & { profile?: Record<string, unknown> };
    try { value = JSON.parse(await readLocalFile(join(dir, file), MAX_PROFILE_BYTES) ?? "null"); if (!value) continue; } catch { continue; }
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

async function readSeeded(dataDir: string): Promise<Record<string, number>> {
  try {
    const value = JSON.parse(await readLocalFile(join(dataDir, BUILTIN_STATE_FILE), MAX_FACTORY_BYTES) ?? "{}") as { seeded?: unknown };
    return value.seeded && typeof value.seeded === "object" ? value.seeded as Record<string, number> : {};
  } catch {
    return {};
  }
}

async function writeBuiltinProfile(dir: string, style: BuiltinStyle, now: Date): Promise<void> {
  await plainLocalDirectory(dir, true);
  for (const sub of ["raw", "_meta"]) await plainLocalDirectory(join(dir, sub), true);
  await writeLocalFileAtomic(join(dir, PROFILE_FILE), `${JSON.stringify({
    profile: style.profile,
    summary: style.summary,
    sampleCount: style.sampleCount,
    updatedAt: now.toISOString().slice(0, 10),
    builtin: { version: style.version },
  }, null, 2)}\n`, MAX_PROFILE_BYTES);
}

/** Put the shipped styles into the library (see above). Returns the names written. */
export async function seedBuiltinStyles(root: string, dataDir: string, styles: BuiltinStyle[], now = new Date()): Promise<string[]> {
  // Reserve each style immediately, so a following read cannot overtake initialization.
  const results = await Promise.all(styles.map(async style => {
    const dir = join(root, assertStyleName(style.name));
    return queueLocalOperation(dir, () => queueLocalOperation(join(dataDir, BUILTIN_STATE_FILE), async () => {
      await plainLocalDirectory(dataDir, true);
      await safeLocalFile(join(dataDir, BUILTIN_STATE_FILE), MAX_FACTORY_BYTES);
      const seeded = await readSeeded(dataDir);
      await plainLocalDirectory(root, true); await plainLocalDirectory(dirname(root));
      const exists = await isPlainDirectory(dir);
      if (!exists && seeded[style.name] !== undefined) return null; // the user deleted it
      let write = true;
      if (exists) {
        const current = await readProfile(dir);
        const ours = current?.builtinVersion ?? null;
        if (ours === null || ours >= style.version) { // user's own, or up to date
          seeded[style.name] = Math.max(seeded[style.name] ?? 0, ours ?? style.version);
          write = false;
        }
      }
      if (write) {
        await writeBuiltinProfile(dir, style, now);
        seeded[style.name] = style.version;
      }
      await writeLocalFileAtomic(join(dataDir, BUILTIN_STATE_FILE), JSON.stringify({ seeded }), MAX_FACTORY_BYTES);
      return write ? style.name : null;
    }));
  }));
  return results.filter((name): name is string => name !== null);
}

const MAX_SAMPLE_CHARS = 200_000;

/** Create a style folder with the corpus layout the writing-dna skill expects. Idempotent. */
export async function createLocalStyle(root: string, name: unknown): Promise<string> {
  const styleName = assertStyleName(name);
  const dir = join(root, styleName);
  return queueLocalOperation(dir, async () => {
    await plainLocalDirectory(root, true); await plainLocalDirectory(dirname(root));
    await plainLocalDirectory(dir, true);
    for (const sub of ["raw", "_meta"]) await plainLocalDirectory(join(dir, sub), true);
    return styleName;
  });
}

/**
 * Save pasted text as one sample in raw/. The file name follows the skill's
 * `YYYY-MM-DD 类型 标题-来源.md` convention; an existing file is never overwritten.
 */
export async function addLocalStyleText(root: string, name: unknown, title: unknown, text: unknown, now = new Date()): Promise<string> {
  const styleName = assertStyleName(name);
  const dir = join(root, styleName, "raw");
  return queueLocalOperation(join(root, styleName), async () => {
    if (!await isPlainDirectory(root)) throw codedError("Style not found", "NOT_FOUND");
    await plainLocalDirectory(dirname(root));
    if (!await isPlainDirectory(join(root, styleName))) throw codedError("Style not found", "NOT_FOUND");
    if (!await isPlainDirectory(dir)) throw codedError("Style not found", "NOT_FOUND");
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
        await writeLocalFileAtomic(file, `${text.trim()}\n`, MAX_FACTORY_BYTES, true);
        return file.slice(dir.length + 1);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      }
    }
    throw codedError("Too many samples with the same title", "FAILED_PRECONDITION");
  });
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

export async function loadFactoryDocument(dataDir: string): Promise<NexcutFactoryDocument | null> {
  return queueLocalOperation(join(dataDir, FACTORY_FILE), async () => {
    const raw = await readLocalFile(join(dataDir, FACTORY_FILE), MAX_FACTORY_BYTES);
    if (raw === null) return null;
    // A damaged file is surfaced, not silently replaced by an empty document.
    const value: unknown = JSON.parse(raw);
    serializeFactory(value);
    return value as NexcutFactoryDocument;
  });
}

export async function saveFactoryDocument(dataDir: string, value: unknown): Promise<void> {
  const json = serializeFactory(value);
  return queueLocalOperation(join(dataDir, FACTORY_FILE), async () => {
    await plainLocalDirectory(dataDir, true);
    await writeLocalFileAtomic(join(dataDir, FACTORY_FILE), json, MAX_FACTORY_BYTES);
  });
}
