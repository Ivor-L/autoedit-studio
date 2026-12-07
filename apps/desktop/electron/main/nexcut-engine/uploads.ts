import { closeSync, constants, createReadStream, mkdtempSync, openSync, rmSync, writeSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { checkedEnginePath, engineError, type EngineTransport, type EngineReply } from "./transport";

export type UploadInput = { id: string; path: string; size: number; contentType: string };
type Upload = UploadInput & { owner: number; directory: string; file: string; fd: number | null; written: number; committing: boolean; timer: ReturnType<typeof setTimeout>; stream?: ReturnType<typeof createReadStream> };
const MAX_BYTES = 2 * 1024 ** 3;
const MAX_CHUNK = 1024 ** 2;

/** Main owns temporary upload bytes; no caller path is ever opened. */
export class EngineUploads {
  private uploads = new Map<string, Upload>();
  private disposed = false;
  private transport: EngineTransport;
  private options: { tempDir?: string; ttlMs?: number };
  constructor(transport: EngineTransport, options: { tempDir?: string; ttlMs?: number } = {}) { this.transport = transport; this.options = options; }
  private key(owner: number, id: string): string {
    if (!Number.isInteger(owner) || !/^[a-zA-Z0-9_-]{8,80}$/.test(id)) throw engineError("INVALID_ARGUMENT", "Invalid upload identity");
    return `${owner}:${id}`;
  }
  private get(owner: number, id: string): Upload {
    const upload = this.uploads.get(this.key(owner, id));
    if (!upload || this.disposed) throw engineError("NOT_FOUND", "Upload no longer available");
    return upload;
  }
  begin(owner: number, input: UploadInput): void {
    const key = this.key(owner, input.id);
    checkedEnginePath(input.path);
    const path = input.path.split("?")[0];
    if (!["/api/uploads", "/api/materials/upload", "/api/cloud/content/uploads"].includes(path)) throw engineError("PERMISSION_DENIED", "Upload endpoint not allowed");
    if (!Number.isSafeInteger(input.size) || input.size <= 0 || input.size > MAX_BYTES) throw engineError("INVALID_ARGUMENT", "Invalid upload size");
    if (!/^(application\/octet-stream|multipart\/form-data; boundary=[a-zA-Z0-9'()+_,.\/:=?-]{1,80})$/.test(input.contentType)) throw engineError("INVALID_ARGUMENT", "Invalid upload type");
    if (this.disposed || this.uploads.has(key) || this.uploads.size >= 4 || [...this.uploads.values()].filter(x => x.owner === owner).length >= 2 || [...this.uploads.values()].reduce((sum, x) => sum + x.size, input.size) > MAX_BYTES) throw engineError("BUSY", "Upload capacity reached");
    const directory = mkdtempSync(join(this.options.tempDir ?? tmpdir(), "nexcut-upload-"));
    const file = join(directory, "body");
    try {
      const fd = openSync(file, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY | constants.O_NOFOLLOW, 0o600);
      const timer = setTimeout(() => this.cancel(owner, input.id), this.options.ttlMs ?? 120_000); timer.unref();
      this.uploads.set(key, { ...input, owner, directory, file, fd, written: 0, committing: false, timer });
    } catch (error) { rmSync(directory, { recursive: true, force: true }); throw error; }
  }
  append(owner: number, id: string, offset: number, bytes: unknown): number {
    const upload = this.get(owner, id);
    if (!(bytes instanceof Uint8Array) || bytes.byteLength < 1 || bytes.byteLength > MAX_CHUNK || upload.committing || upload.fd === null || offset !== upload.written || upload.written + bytes.byteLength > upload.size) throw engineError("INVALID_ARGUMENT", "Out-of-order or oversized upload chunk");
    let sent = 0;
    while (sent < bytes.byteLength) sent += writeSync(upload.fd, bytes, sent, bytes.byteLength - sent);
    upload.written += sent; upload.timer.refresh();
    return upload.written;
  }
  async commit(owner: number, id: string): Promise<EngineReply> {
    const upload = this.get(owner, id);
    if (upload.committing || upload.written !== upload.size || upload.fd === null) throw engineError("INVALID_ARGUMENT", "Upload is incomplete or already submitted");
    upload.committing = true; clearTimeout(upload.timer); closeSync(upload.fd); upload.fd = null;
    const stream = createReadStream(upload.file); upload.stream = stream;
    try {
      return await this.transport.request(owner, { id, path: upload.path, method: "POST" }, { body: Readable.toWeb(stream) as ReadableStream<Uint8Array>, size: upload.size, contentType: upload.contentType });
    } finally { this.cancel(owner, id); }
  }
  cancel(owner: number, id: string): void {
    const key = this.key(owner, id), upload = this.uploads.get(key);
    this.transport.cancel(owner, id);
    if (!upload) return;
    this.uploads.delete(key); clearTimeout(upload.timer); upload.stream?.destroy();
    if (upload.fd !== null) closeSync(upload.fd);
    rmSync(upload.directory, { recursive: true, force: true });
  }
  cancelOwner(owner: number): void { for (const upload of [...this.uploads.values()]) if (upload.owner === owner) this.cancel(owner, upload.id); }
  dispose(): void { this.disposed = true; for (const upload of [...this.uploads.values()]) this.cancel(upload.owner, upload.id); }
}
