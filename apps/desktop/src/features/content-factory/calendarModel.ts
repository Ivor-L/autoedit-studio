// Date-only arithmetic uses UTC to avoid local DST changing the calendar grid.
import type { CalendarInput, CalendarItem } from "./calendar";

export type CalendarView = "month" | "week";
export const CALENDAR_DRAG = "application/x-nexcut-calendar";
export type CalendarDrag = { kind: "project" | "topic" | "entry"; id: string };
export function parseDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
}
export function dayKey(date: Date): string { return date.toISOString().slice(0, 10); }
export function addDays(value: string, days: number): string {
  const date = parseDate(value);
  if (!date || !Number.isInteger(days)) throw new Error("Invalid calendar date");
  date.setUTCDate(date.getUTCDate() + days);
  return dayKey(date);
}
export function weekStart(value: string): string {
  const date = parseDate(value);
  if (!date) throw new Error("Invalid calendar date");
  return addDays(value, -((date.getUTCDay() + 6) % 7));
}
export function calendarDays(value: string, view: CalendarView): string[] {
  const first = view === "month" ? weekStart(`${value.slice(0, 7)}-01`) : weekStart(value);
  return Array.from({ length: view === "month" ? 42 : 7 }, (_, index) => addDays(first, index));
}
export function shiftCalendar(value: string, view: CalendarView, offset: number): string {
  if (view === "week") return addDays(value, offset * 7);
  const date = parseDate(`${value.slice(0, 7)}-01`);
  if (!date) throw new Error("Invalid calendar date");
  date.setUTCMonth(date.getUTCMonth() + offset);
  return dayKey(date);
}
export function localDate(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}
export function localTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}
export function validTimezone(value: string): boolean {
  try { new Intl.DateTimeFormat("en", { timeZone: value }); return Boolean(value); } catch { return false; }
}
export function dateLabel(value: string, locale: string, monthOnly = false): string {
  const date = parseDate(value);
  if (!date) return value;
  return new Intl.DateTimeFormat(locale, { timeZone: "UTC", year: "numeric", month: "long", ...(monthOnly ? {} : { day: "numeric", weekday: "short" }) }).format(date);
}
export function defaultCalendarInput(date: string, platform = "抖音"): CalendarInput {
  return { title: "", date, time: "18:00", timezone: localTimezone(), platform, notes: "", locked: true, autoGenerate: false, leadHours: 24 };
}
export function validCalendarInput(input: CalendarInput): boolean {
  if (!input.title.trim() || input.title.length > 200 || !parseDate(input.date)
    || !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.time) || !validTimezone(input.timezone)
    || !input.platform.trim() || input.notes.length > 1000 || !Number.isInteger(input.leadHours)
    || input.leadHours < 0 || input.leadHours > 168 || (input.inspirationId && input.recommendationId)) return false;
  const gen = input.generation;
  if (!gen) return !input.autoGenerate;
  return Boolean(gen.avatarId) && ["zh-CN", "yue"].includes(gen.language) && Number.isInteger(gen.durationSeconds)
    && gen.durationSeconds >= 15 && gen.durationSeconds <= 180 && gen.requirement.length <= 1000
    && [gen.maxCredits, gen.dailyCredits, gen.monthlyCredits].every((value) => Number.isSafeInteger(value) && value > 0)
    && gen.maxCredits <= gen.dailyCredits && gen.dailyCredits <= gen.monthlyCredits;
}
export function parseCalendarDrag(text: string): CalendarDrag | null {
  if (!text || text.length > 500) return null;
  try {
    const value: unknown = JSON.parse(text);
    if (!value || typeof value !== "object") return null;
    const item = value as Record<string, unknown>;
    return ["project", "topic", "entry"].includes(String(item.kind)) && typeof item.id === "string" && item.id.length > 0 && item.id.length <= 200
      ? { kind: item.kind as CalendarDrag["kind"], id: item.id } : null;
  } catch { return null; }
}
export function mergeCalendarItem(items: CalendarItem[], item: CalendarItem): CalendarItem[] {
  return [...items.filter((value) => value.id !== item.id), item].sort((a, b) => `${a.date} ${a.time} ${a.id}`.localeCompare(`${b.date} ${b.time} ${b.id}`));
}
export function canMoveCalendarItem(item: CalendarItem): boolean {
  return item.status !== "generating" && item.status !== "uncertain" && !item.activeRunId;
}
