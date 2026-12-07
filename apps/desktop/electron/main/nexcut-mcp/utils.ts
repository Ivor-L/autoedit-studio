import { mkdir, lstat, readFile, open, rename, unlink } from "node:fs/promises";
import { dirname } from "node:path";
import { randomUUID } from "node:crypto";

export class EditingMcpError extends Error {
  readonly code: string;
  constructor(code: string) { super(code); this.code = code; }
}
export type JsonObject = Record<string, unknown>;
export function record(value: unknown): JsonObject {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new EditingMcpError("invalid_input");
  return value as JsonObject;
}
export function id(value: unknown): string {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(value)) throw new EditingMcpError("invalid_input");
  return value;
}
export function text(value: unknown, limit = 200): string {
  if (typeof value !== "string" || value.length > limit || /[\u0000-\u001f]/.test(value)) throw new EditingMcpError("invalid_input");
  return value;
}
export function exact(value: JsonObject, keys: string[]): void {
  if (Object.keys(value).some(key => !keys.includes(key))) throw new EditingMcpError("invalid_input");
}
export function choice(value: unknown, choices: string[], fallback: string): string {
  const selected = value === undefined ? fallback : value;
  if (typeof selected !== "string" || !choices.includes(selected)) throw new EditingMcpError("invalid_input");
  return selected;
}
export async function privateDirectory(path: string): Promise<void> {
  await mkdir(path, { recursive: true, mode: 0o700 });
  if (!(await lstat(path)).isDirectory()) throw new EditingMcpError("invalid_local_state");
}
export async function loadJson(path: string, limit = 8 * 1024 * 1024): Promise<unknown | null> {
  try {
    const stat = await lstat(path);
    if (!stat.isFile() || stat.size > limit) throw new EditingMcpError("invalid_local_state");
    return JSON.parse(await readFile(path, "utf8")) as unknown;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}
export async function saveJson(path: string, value: unknown): Promise<void> {
  await privateDirectory(dirname(path));
  const temp = `${path}.${randomUUID()}.tmp`;
  const file = await open(temp, "wx", 0o600);
  try {
    await file.writeFile(JSON.stringify(value));
    await file.sync();
  } finally { await file.close(); }
  try { await rename(temp, path); } finally { await unlink(temp).catch(() => undefined); }
}
export async function responseJson(response: Response, maximum = 512 * 1024): Promise<JsonObject | unknown[]> {
  if (!response.body) throw new EditingMcpError("invalid_response");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const item = await reader.read();
      if (item.done) break;
      size += item.value.byteLength;
      if (size > maximum) throw new EditingMcpError("response_too_large");
      chunks.push(item.value);
    }
  } finally { await reader.cancel().catch(() => undefined); }
  const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  return Array.isArray(parsed) ? parsed : record(parsed);
}
export function safeError(error: unknown): string {
  return error instanceof EditingMcpError ? error.code : "device_operation_failed";
}
