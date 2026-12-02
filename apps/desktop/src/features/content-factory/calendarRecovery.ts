// A small account-scoped outbox for explicit calendar mutations, never an auto-dispatch queue.
import { calendar, calendarInput, type CalendarInput, type CalendarItem, type CalendarPreview } from "./calendar";
import { validCalendarInput } from "./calendarModel";
import { profileScope } from "./profileScope";
import { CloudError } from "./cloud";

export interface CalendarMutation {
  version: 1;
  kind: "create" | "update" | "produce";
  key: string;
  input: CalendarInput;
  entry?: { id: string; revision: number };
  preview?: CalendarPreview;
}
const storageKey = (accountId: string) => `nexcut.calendar.mutation.${encodeURIComponent(accountId)}${profileScope().profileId ? `.profile.${encodeURIComponent(profileScope().profileId!)}` : ""}`;
const record = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === "object" && !Array.isArray(value));
function isInput(value: unknown): value is CalendarInput {
  if (!record(value) || !["title", "date", "time", "timezone", "platform", "notes"].every((key) => typeof value[key] === "string")
    || typeof value.locked !== "boolean" || typeof value.autoGenerate !== "boolean" || typeof value.leadHours !== "number"
    || !["inspirationId", "recommendationId", "projectId"].every((key) => value[key] === undefined || typeof value[key] === "string")) return false;
  const gen = value.generation;
  if (gen !== undefined && (!record(gen) || !["avatarId", "language", "requirement"].every((key) => typeof gen[key] === "string")
    || !["durationSeconds", "maxCredits", "dailyCredits", "monthlyCredits"].every((key) => typeof gen[key] === "number"))) return false;
  return validCalendarInput(value as unknown as CalendarInput);
}
function isPreview(value: unknown): value is CalendarPreview {
  return record(value) && typeof value.previewId === "string" && Boolean(value.previewId)
    && typeof value.expiresAt === "string" && Number.isFinite(Date.parse(value.expiresAt))
    && ["totalCredits", "scriptCredits", "videoCredits", "balance"].every((key) => typeof value[key] === "number" && Number.isFinite(value[key]) && value[key] >= 0)
    && typeof value.workerAvailable === "boolean";
}
export function readCalendarMutation(accountId: string): CalendarMutation | null {
  const raw = localStorage.getItem(storageKey(accountId));
  if (!raw) return null;
  const value: unknown = JSON.parse(raw);
  if (!record(value) || value.version !== 1 || !["create", "update", "produce"].includes(String(value.kind))
    || typeof value.key !== "string" || !value.key || !isInput(value.input)
    || (value.preview !== undefined && !isPreview(value.preview))
    || (value.kind !== "create" && (!record(value.entry) || typeof value.entry.id !== "string" || !value.entry.id
      || !Number.isSafeInteger(value.entry.revision) || Number(value.entry.revision) < 1))
    || ((value.kind === "produce" || value.input.autoGenerate) && !isPreview(value.preview))) {
    throw new Error("Invalid calendar recovery record");
  }
  const pending = value as unknown as CalendarMutation;
  return { ...pending, input: calendarInput(pending.input) };
}
export function persistCalendarMutation(accountId: string, pending: CalendarMutation): void {
  const existing = readCalendarMutation(accountId);
  if (existing && existing.key !== pending.key) throw new Error("Unresolved calendar request");
  localStorage.setItem(storageKey(accountId), JSON.stringify(pending));
}
export function clearCalendarMutation(accountId: string, key: string): void {
  if (readCalendarMutation(accountId)?.key === key) localStorage.removeItem(storageKey(accountId));
}
export const uncertainCalendarResponse = (error: unknown): boolean =>
  !(error instanceof CloudError && [400, 401, 402, 403, 404, 409, 422, 429, 503].includes(error.status));
export async function replayCalendarMutation(pending: CalendarMutation): Promise<{ item: CalendarItem }> {
  if (pending.kind === "create") return calendar.create(pending.input, pending.key, pending.preview?.previewId);
  const entry = pending.entry!;
  if (pending.kind === "produce") return calendar.produce(entry.id, entry.revision, pending.preview!.previewId, pending.key);
  // PUT is revision-fenced rather than keyed: observe a lost successful response before retrying.
  const result = await calendar.get(entry.id);
  if (result.item.revision !== entry.revision) {
    if (JSON.stringify(calendarInput(result.item)) === JSON.stringify(pending.input)) return result;
    throw new CloudError("invalid", "Calendar revision changed", 409);
  }
  return calendar.update(entry.id, pending.input, entry.revision, pending.preview?.previewId);
}
export function calendarRecoveryEditor(pending: CalendarMutation): { initial: CalendarInput; item?: CalendarItem; recovery: CalendarMutation } {
  return { initial: pending.input, recovery: pending, ...(pending.entry ? { item: {
    ...pending.input, ...pending.entry, status: "planned", directionId: null, directionRevision: null,
    createdAt: "", updatedAt: "", productionAt: null,
  } as CalendarItem } : {}) };
}
