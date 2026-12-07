import { createHash } from "node:crypto";
import { createReadStream, openAsBlob } from "node:fs";
import { EditingMcpError, record, responseJson, type JsonObject } from "./utils";
import type { EditingCall, GatewayRequest } from "./executor";

const TRANSFER_MS = 15 * 60_000;
const PREFIX = "mcp-temp/v1/";
type Checksums = { size: number; sha256: string; contentMd5: string };

/** Treat authenticated transfer descriptions as data; no account headers or arbitrary URLs. */
export function validateOssTransfer(value: JsonObject, method: "GET" | "PUT", checksums?: Checksums): { url: string; headers: Headers } {
  const rawUrl = method === "GET" ? value.download_url : value.upload_url;
  if (typeof rawUrl !== "string") throw new EditingMcpError("invalid_oss_transfer");
  let url: URL;
  try { url = new URL(rawUrl); } catch { throw new EditingMcpError("invalid_oss_transfer"); }
  const match = /^([a-z0-9][a-z0-9-]{1,61}[a-z0-9])\.oss-(cn-[a-z0-9]+)\.aliyuncs\.com$/.exec(url.hostname);
  const expectedHost = value.allowed_host;
  if (!match || url.protocol !== "https:" || url.port || url.username || url.password || url.hash
      || rawUrl.split(/[?#]/, 1)[0] !== `${url.origin}${url.pathname}`
      || (expectedHost !== undefined && expectedHost !== url.hostname)
      || !url.pathname.startsWith(`/${PREFIX}`) || !/^\/[A-Za-z0-9_./-]+$/.test(url.pathname)
      || url.pathname.split("/").some(part => part === ".." || part === ".")) throw new EditingMcpError("invalid_oss_transfer");
  const query = url.searchParams;
  const date = query.get("x-oss-date") ?? "";
  const expires = Number(query.get("x-oss-expires"));
  const credential = query.get("x-oss-credential") ?? "";
  const dateIso = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(date);
  if (!dateIso || query.get("x-oss-signature-version") !== "OSS4-HMAC-SHA256"
      || !/^[a-f0-9]{64}$/.test(query.get("x-oss-signature") ?? "")
      || !Number.isInteger(expires) || expires < 1 || expires > (method === "GET" ? 60 : 900)
      || !new RegExp(`^[A-Za-z0-9_-]+/${date.slice(0, 8)}/${match[2]}/oss/aliyun_v4_request$`).test(credential)) throw new EditingMcpError("invalid_oss_transfer");
  const signingTime = Date.parse(`${dateIso[1]}-${dateIso[2]}-${dateIso[3]}T${dateIso[4]}:${dateIso[5]}:${dateIso[6]}Z`);
  if (!Number.isFinite(signingTime) || signingTime > Date.now() + 60_000 || signingTime + expires * 1000 <= Date.now()) throw new EditingMcpError("expired_oss_transfer");
  for (const key of new Set(query.keys())) if (query.getAll(key).length !== 1) throw new EditingMcpError("invalid_oss_transfer");
  const supplied = record((method === "GET" ? value.download_headers : value.upload_headers) ?? {});
  const headers = new Headers();
  const allowed = method === "GET" ? new Set(["cache-control"]) : new Set([
    "content-length", "content-type", "content-md5", "cache-control", "x-oss-meta-sha256", "x-oss-meta-upload-policy",
    "x-oss-object-acl", "x-oss-server-side-encryption", "x-oss-forbid-overwrite",
  ]);
  for (const [key, val] of Object.entries(supplied)) {
    if (!allowed.has(key.toLowerCase()) || typeof val !== "string" || /[\r\n\u0000]/.test(val) || headers.has(key)) throw new EditingMcpError("invalid_oss_transfer");
    headers.set(key, val);
  }
  if (method === "PUT") {
    if (!checksums || value.method !== "PUT" || headers.get("content-length") !== String(checksums.size)
        || headers.get("content-md5") !== checksums.contentMd5 || headers.get("x-oss-meta-sha256") !== checksums.sha256
        || headers.get("x-oss-meta-upload-policy") !== "private-aes256-no-overwrite-v1"
        || headers.get("content-type") !== "application/octet-stream" || headers.get("x-oss-object-acl") !== "private"
        || headers.get("x-oss-server-side-encryption") !== "AES256" || headers.get("x-oss-forbid-overwrite") !== "true"
        || headers.get("cache-control") !== "private, no-store") throw new EditingMcpError("invalid_oss_transfer");
    const signed = new Set((query.get("x-oss-additional-headers") ?? "").split(";"));
    if (!signed.has("content-length") || !signed.has("cache-control")) throw new EditingMcpError("invalid_oss_transfer");
  }
  return { url: rawUrl, headers };
}

export async function downloadOssAsset(description: JsonObject, size: number, sha256: string, fetchImpl: typeof fetch, signal: AbortSignal): Promise<Response> {
  if (description.storage !== "oss" || description.size_bytes !== size || description.sha256 !== sha256) throw new EditingMcpError("invalid_asset");
  const transfer = validateOssTransfer(description, "GET");
  const response = await fetchImpl(transfer.url, { method: "GET", headers: transfer.headers, redirect: "error",
    signal: AbortSignal.any([signal, AbortSignal.timeout(TRANSFER_MS)]) });
  if (!response.ok || response.status !== 200 || !response.body) throw new EditingMcpError("asset_unavailable");
  const length = response.headers.get("content-length");
  if (length !== null && length !== String(size)) { await response.body.cancel(); throw new EditingMcpError("invalid_asset"); }
  return response;
}

export async function fileChecksums(path: string, size: number, signal: AbortSignal): Promise<Checksums> {
  const sha256 = createHash("sha256"), md5 = createHash("md5");
  let measured = 0;
  for await (const chunk of createReadStream(path, { signal })) {
    signal.throwIfAborted(); measured += chunk.length;
    if (measured > size) throw new EditingMcpError("invalid_output");
    sha256.update(chunk); md5.update(chunk);
  }
  if (measured !== size) throw new EditingMcpError("invalid_output");
  return { size, sha256: sha256.digest("hex"), contentMd5: md5.digest("base64") };
}

export async function uploadOssOutput(path: string, checksums: Checksums, call: EditingCall, deviceId: string, jobId: string,
  gateway: GatewayRequest, fetchImpl: typeof fetch, signal: AbortSignal): Promise<void> {
  const metadata = { size_bytes: checksums.size, sha256: checksums.sha256, content_md5: checksums.contentMd5,
    call_id: call.call_id, lease_token: call.lease_token };
  const base = `/api/nexcut/mcp/device/${deviceId}/jobs/${jobId}/output`;
  const request = async (suffix: string): Promise<JsonObject> => {
    const response = await gateway(`${base}/${suffix}`, { method: "POST", signal,
      headers: { "Content-Type": "application/json" }, body: JSON.stringify(metadata) });
    if (!response.ok) throw new EditingMcpError("output_upload_failed");
    const body = record(await responseJson(response));
    return record(body.data ?? body);
  };
  const prepared = await request("prepare");
  if (prepared.storage !== "oss") throw new EditingMcpError("invalid_oss_transfer");
  if (prepared.already_ready !== true) {
    const transfer = validateOssTransfer(prepared, "PUT", checksums);
    const response = await fetchImpl(transfer.url, { method: "PUT", headers: transfer.headers, body: await openAsBlob(path), redirect: "error",
      signal: AbortSignal.any([signal, AbortSignal.timeout(TRANSFER_MS)]) });
    // A lost previous response may leave a completed, non-overwritable object.
    // Complete verifies its actual size/checksum; do not blindly upload a replacement.
    if (!response.ok && response.status !== 409) throw new EditingMcpError("output_upload_failed");
    await response.body?.cancel().catch(() => undefined);
  }
  const verified = await request("complete");
  if (verified.sha256 !== checksums.sha256 || verified.size_bytes !== checksums.size) throw new EditingMcpError("invalid_output");
}
