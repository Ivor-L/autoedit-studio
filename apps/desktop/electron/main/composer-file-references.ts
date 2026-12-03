import { randomUUID } from "node:crypto";
import { mkdir, readFile, realpath, stat, writeFile } from "node:fs/promises";
import { basename, isAbsolute, join } from "node:path";
import { ErrorCodes, type ComposerPastedFile } from "@pi-desktop/shared";
import { importComposerFiles, mimeTypeForPath } from "./composer-paste.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type FileReference =
  | { version: 1; path: string; projectPath: string; sessionId: string }
  | { version: 2; scope: "session"; path: string; sessionId: string };

async function referenceRoot(dataDir: string): Promise<string> {
  const data = await realpath(dataDir);
  const root = join(data, "composer-file-references");
  await mkdir(root, { recursive: true });
  if (await realpath(root) !== root) throw new Error("file reference directory was redirected");
  return root;
}

/** Called only with paths consumed from a sender-bound native selection. */
export async function referenceComposerFiles(
  dataDir: string,
  sessionId: string,
  projectPath: string | undefined,
  paths: string[],
  maxFiles: 20 | 50 = 20,
): Promise<ComposerPastedFile[]> {
  if (!/^[A-Za-z0-9_-]+$/.test(sessionId)) throw new Error("invalid session id");
  if (paths.length > maxFiles) throw new Error(`too many referenced files (maximum ${maxFiles})`);
  const project = projectPath ? await realpath(projectPath) : undefined;
  if (project && !(await stat(project)).isDirectory()) throw new Error("file references require a local project directory");
  const prepared = await Promise.all(paths.map(async path => {
    if (typeof path !== "string" || !isAbsolute(path)) throw new Error("file reference path must be absolute");
    const canonical = await realpath(path);
    const info = await stat(canonical);
    if (!info.isFile() || !Number.isSafeInteger(info.size) || info.size < 0) throw new Error("selected path is not a regular file with a valid size");
    return { path: canonical, size: info.size };
  }));
  const root = await referenceRoot(dataDir);
  return Promise.all(prepared.map(async ({ path, size }) => {
    const localReference = randomUUID();
    const record: FileReference = project
      ? { version: 1, path, projectPath: project, sessionId }
      : { version: 2, scope: "session", path, sessionId };
    await writeFile(join(root, `${localReference}.json`), JSON.stringify(record), { flag: "wx", mode: 0o600 });
    return { path, name: basename(path), kind: "file" as const, mimeType: mimeTypeForPath(path), size, localReference };
  }));
}

/** Refresh metadata only; reading contents still belongs to normal tool admission. */
export async function resolveComposerFileReference(
  dataDir: string,
  projectPath: string | undefined,
  path: string,
  localReference: string,
  sessionId?: string,
  remote = false,
): Promise<ComposerPastedFile> {
  if (remote) {
    throw Object.assign(new Error("local file references are unavailable in a remote session"), { errorCode: ErrorCodes.PATH_OUTSIDE_WORKSPACE });
  }
  if (!UUID.test(localReference)) {
    throw Object.assign(new Error("local file reference is unavailable in this project"), { errorCode: ErrorCodes.PATH_OUTSIDE_WORKSPACE });
  }
  const root = await referenceRoot(dataDir);
  const recordPath = join(root, `${localReference}.json`);
  if (await realpath(recordPath) !== recordPath) throw new Error("file reference record was redirected");
  const record: FileReference = JSON.parse(await readFile(recordPath, "utf8"));
  const matchesScope = record.version === 1
    ? Boolean(projectPath && record.projectPath === await realpath(projectPath))
    : record.version === 2 && record.scope === "session" && !projectPath &&
      typeof sessionId === "string" && /^[A-Za-z0-9_-]+$/.test(sessionId) && record.sessionId === sessionId;
  if (record.path !== path || !matchesScope) {
    throw Object.assign(new Error("local file reference does not belong to this session or project"), { errorCode: ErrorCodes.PATH_OUTSIDE_WORKSPACE });
  }
  try {
    if (await realpath(path) !== path) throw new Error("referenced file was redirected");
    const info = await stat(path);
    if (!info.isFile()) throw new Error("referenced path is not a file");
    return { path, name: basename(path), kind: "file", mimeType: mimeTypeForPath(path), size: info.size, localReference };
  } catch (cause) {
    throw Object.assign(new Error(`Referenced file is unavailable: ${path}`, { cause }), { errorCode: ErrorCodes.NOT_FOUND });
  }
}

/**
 * Native-picker admission only: paths must come from the consumed sender-bound
 * token, never renderer path strings. Media stays metadata-only until a normally
 * permissioned tool reads it. Non-media retains the bounded scratch-copy route.
 */
export async function importComposerSelection(
  dataDir: string,
  sessionId: string,
  projectPath: string | undefined,
  paths: string[],
  remote = false,
): Promise<ComposerPastedFile[]> {
  if (!/^[A-Za-z0-9_-]+$/.test(sessionId)) throw new Error("invalid session id");
  if (paths.length > 50) throw new Error("too many selected files (maximum 50)");
  const selected = await Promise.all(paths.map(async path => {
    if (typeof path !== "string" || !isAbsolute(path)) throw new Error("selected path must be absolute");
    const canonical = await realpath(path);
    const info = await stat(canonical);
    if (!info.isFile() || !Number.isSafeInteger(info.size) || info.size < 0) throw new Error("selected path is not a regular file with a valid size");
    const mime = mimeTypeForPath(canonical);
    return { path: canonical, media: mime.startsWith("video/") || mime.startsWith("audio/") };
  }));
  const media = selected.filter(file => file.media);
  if (media.length && remote) throw new Error("video/audio references require a local session");
  // Validate the project before any mixed-batch copy creates scratch files.
  if (media.length && projectPath && !(await stat(await realpath(projectPath))).isDirectory()) throw new Error("file references require a local project directory");
  const copies = await importComposerFiles(dataDir, sessionId, selected.filter(file => !file.media).map(file => file.path));
  const references = media.length ? await referenceComposerFiles(dataDir, sessionId, projectPath, media.map(file => file.path), 50) : [];
  let copyIndex = 0, referenceIndex = 0;
  return selected.map(file => file.media ? references[referenceIndex++]! : copies[copyIndex++]!);
}
