import { api } from "../../lib/api";
import { requestBreakdown, type BreakdownRequest } from "../autoedit/engine";
import { engineFetch } from "../autoedit/engine-client";
import { assertProfileScope, type ProfileScope } from "./profileScope";

export interface PresetRequestInput { url: string; note: string }
export function safePresetRequest(input: PresetRequestInput): boolean {
  if (!input.url || input.url.length > 500 || input.note.length > 500 || /[\u0000-\u0020\u007f]/.test(input.url)) return false;
  try { const url = new URL(input.url); return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password; }
  catch { return false; }
}
function checkedReceipt(value: unknown, input: PresetRequestInput, pendingOnly: boolean): BreakdownRequest {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("Invalid preset request receipt");
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || !row.id.trim() || row.id.length > 200 || row.url !== input.url || row.note !== input.note
    || typeof row.status !== "string" || !(pendingOnly ? row.status === "pending" : ["pending", "accepted", "published", "rejected"].includes(row.status))
    || typeof row.createdAt !== "string" || !row.createdAt.trim()
    || (row.adminNote != null && typeof row.adminNote !== "string") || (row.presetId != null && typeof row.presetId !== "string")) throw Error("Invalid preset request receipt");
  return value as BreakdownRequest;
}
const key = (scope: ProfileScope, id: string) => `nexcut.motion-preset.${JSON.stringify([scope.accountId, scope.profileId, id])}`;
const pending = new Set<string>();
/** Mark before POST. Even a lost response/remount must reconcile, never blindly replay. */
export function retainedPresetRequest(scope: ProfileScope, id: string): PresetRequestInput | null {
  const raw = localStorage.getItem(key(scope, id));
  if (!raw) return null;
  const value: unknown = JSON.parse(raw);
  if (!value || typeof value !== "object" || !("url" in value) || !("note" in value) || typeof value.url !== "string" || typeof value.note !== "string" || !safePresetRequest({ url: value.url, note: value.note })) throw Error("Invalid retained preset request");
  return { url: value.url, note: value.note };
}
async function verifyOwner(scope: ProfileScope): Promise<void> {
  assertProfileScope(scope);
  const account = await api.nexcutAccountStatus();
  assertProfileScope(scope);
  if (!scope.accountId || !account.loggedIn || account.user?.id !== scope.accountId) throw new DOMException("Account changed", "AbortError");
}
export async function submitMotionPreset(scope: ProfileScope, id: string, input: PresetRequestInput, current: () => boolean): Promise<BreakdownRequest> {
  await verifyOwner(scope);
  if (!current()) throw new DOMException("Context changed", "AbortError");
  const slot = key(scope, id);
  if (!safePresetRequest(input) || pending.has(slot) || retainedPresetRequest(scope, id)) throw Error("Reconcile before retrying");
  localStorage.setItem(slot, JSON.stringify(input));
  pending.add(slot);
  try { return checkedReceipt(await requestBreakdown(input), input, true); }
  finally { pending.delete(slot); }
}
/** Explicit observation only. A clean no-match permits a separate deliberate retry. */
export async function reconcileMotionPreset(scope: ProfileScope, id: string, input: PresetRequestInput, current: () => boolean): Promise<BreakdownRequest | null> {
  await verifyOwner(scope);
  if (!current()) throw new DOMException("Context changed", "AbortError");
  const slot = key(scope, id);
  if (pending.has(slot)) throw Error("Request still in flight");
  const res = await engineFetch("http://127.0.0.1:47321/api/breakdown-requests");
  assertProfileScope(scope);
  if (!current()) throw new DOMException("Context changed", "AbortError");
  if (!res.ok) throw Error(`HTTP ${res.status}`);
  const rows: unknown = await res.json();
  assertProfileScope(scope);
  if (!current()) throw new DOMException("Context changed", "AbortError");
  if (!Array.isArray(rows)) throw Error("Invalid preset request list");
  const matches = rows.filter(row => row && typeof row === "object" && row.url === input.url && row.note === input.note);
  if (matches.length) return checkedReceipt(matches[0], input, false);
  // A malformed list cannot be evidence of absence.
  if (!rows.every(row => row && typeof row === "object" && typeof row.id === "string" && typeof row.url === "string" && typeof row.note === "string"
    && ["pending", "accepted", "published", "rejected"].includes(row.status))) throw Error("Invalid preset request list");
  localStorage.removeItem(slot);
  return null;
}
