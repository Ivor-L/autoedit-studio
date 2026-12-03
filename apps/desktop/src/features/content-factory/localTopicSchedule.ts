// Auto topics run on this machine while NexCut is open. The schedule is local per account and
// profile; a slot missed while the app was closed runs once on the next launch, never repeatedly.
export interface LocalTopicSchedule {
  enabled: boolean;
  frequency: "daily" | "weekly";
  /** 0 = Sunday, used only for weekly schedules. */
  weekday: number;
  /** Local "HH:MM". */
  time: string;
  count: number;
  /** ISO time of the last slot that was run or skipped; slots at or before it never run. */
  lastSlot?: string;
  lastRunAt?: string;
  lastError?: string;
}
export const LOCAL_TOPIC_SCHEDULE_EVENT = "nexcut-local-topic-schedule-changed";
export const DEFAULT_LOCAL_TOPIC_SCHEDULE: LocalTopicSchedule = { enabled: false, frequency: "daily", weekday: 1, time: "09:00", count: 3 };
const key = (accountId: string, profileId: string | null) => `nexcut.localTopics.schedule.v1.${encodeURIComponent(accountId)}.${encodeURIComponent(profileId ?? "default")}`;

export function normalizeSchedule(value: unknown): LocalTopicSchedule {
  const row = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const time = typeof row.time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(row.time) ? row.time : DEFAULT_LOCAL_TOPIC_SCHEDULE.time;
  const weekday = Number.isInteger(row.weekday) && Number(row.weekday) >= 0 && Number(row.weekday) <= 6 ? Number(row.weekday) : DEFAULT_LOCAL_TOPIC_SCHEDULE.weekday;
  const count = Number.isInteger(row.count) ? Math.min(8, Math.max(1, Number(row.count))) : DEFAULT_LOCAL_TOPIC_SCHEDULE.count;
  const text = (field: string) => typeof row[field] === "string" && !Number.isNaN(Date.parse(row[field] as string)) ? row[field] as string : undefined;
  return {
    enabled: row.enabled === true, frequency: row.frequency === "weekly" ? "weekly" : "daily", weekday, time, count,
    ...(text("lastSlot") ? { lastSlot: text("lastSlot") } : {}), ...(text("lastRunAt") ? { lastRunAt: text("lastRunAt") } : {}),
    ...(typeof row.lastError === "string" ? { lastError: row.lastError.slice(0, 300) } : {}),
  };
}
export function readLocalTopicSchedule(accountId: string | null, profileId: string | null): LocalTopicSchedule {
  if (!accountId) return { ...DEFAULT_LOCAL_TOPIC_SCHEDULE };
  try { return normalizeSchedule(JSON.parse(localStorage.getItem(key(accountId, profileId)) || "null")); }
  catch { return { ...DEFAULT_LOCAL_TOPIC_SCHEDULE }; }
}
export function writeLocalTopicSchedule(accountId: string, profileId: string | null, value: LocalTopicSchedule): void {
  localStorage.setItem(key(accountId, profileId), JSON.stringify(normalizeSchedule(value)));
  if (typeof window !== "undefined") window.dispatchEvent(new Event(LOCAL_TOPIC_SCHEDULE_EVENT));
}
/** Saving a schedule never runs a slot that already passed; the next slot is the first. */
export function saveLocalTopicSchedule(accountId: string, profileId: string | null, value: LocalTopicSchedule, now = new Date()): LocalTopicSchedule {
  const latest = latestSlot(value, now);
  const next = { ...normalizeSchedule(value), ...(latest ? { lastSlot: latest.toISOString() } : {}) };
  writeLocalTopicSchedule(accountId, profileId, next);
  return next;
}

/** The most recent scheduled time at or before `now`, in local time. */
export function latestSlot(schedule: Pick<LocalTopicSchedule, "frequency" | "weekday" | "time">, now = new Date()): Date | null {
  const [hours, minutes] = schedule.time.split(":").map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  const slot = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes, 0, 0);
  if (schedule.frequency === "weekly") {
    slot.setDate(slot.getDate() - ((slot.getDay() - schedule.weekday + 7) % 7));
    if (slot > now) slot.setDate(slot.getDate() - 7);
  } else if (slot > now) slot.setDate(slot.getDate() - 1);
  return slot;
}
export function nextSlot(schedule: Pick<LocalTopicSchedule, "frequency" | "weekday" | "time">, now = new Date()): Date | null {
  const latest = latestSlot(schedule, now);
  if (!latest) return null;
  const next = new Date(latest);
  next.setDate(next.getDate() + (schedule.frequency === "weekly" ? 7 : 1));
  return next;
}
/** A slot is due once; it is due if no run or skip has been recorded for it yet. */
export function dueSlot(schedule: LocalTopicSchedule, now = new Date()): Date | null {
  if (!schedule.enabled) return null;
  const latest = latestSlot(schedule, now);
  if (!latest) return null;
  return !schedule.lastSlot || Date.parse(schedule.lastSlot) < latest.getTime() ? latest : null;
}
