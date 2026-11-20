// Radar update schedule: the form edits a structured value, the backend stores a string.
//   manual                 never runs on its own
//   daily@HH:MM            every day at HH:MM
//   weekly@<0-6>@HH:MM     once a week; 0 = Monday … 6 = Sunday
// Older configs used fixed presets (daily-09, daily-20, weekly-mon); they still parse.

export type RadarSchedule =
  | { mode: "manual" }
  | { mode: "daily"; time: string }
  | { mode: "weekly"; weekday: number; time: string };

export const DEFAULT_TIME = "09:00";

const LEGACY_DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

/** "9:5" / "09:05" → "09:05"; anything out of range → null. */
export function normalizeTime(value: string): string | null {
  const match = /^(\d{1,2}):(\d{1,2})$/.exec(value.trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function normalizeWeekday(value: number): number | null {
  return Number.isInteger(value) && value >= 0 && value <= 6 ? value : null;
}

export function serializeSchedule(schedule: RadarSchedule): string {
  if (schedule.mode === "daily") return `daily@${normalizeTime(schedule.time) ?? DEFAULT_TIME}`;
  if (schedule.mode === "weekly") {
    return `weekly@${normalizeWeekday(schedule.weekday) ?? 0}@${normalizeTime(schedule.time) ?? DEFAULT_TIME}`;
  }
  return "manual";
}

/** Parse a stored schedule; unknown or malformed values fall back to manual. */
export function parseSchedule(value: string | null | undefined): RadarSchedule {
  const raw = (value ?? "").trim().toLowerCase();
  const parts = raw.split("@");
  if (parts[0] === "daily" && parts.length === 2) {
    const time = normalizeTime(parts[1]);
    if (time) return { mode: "daily", time };
  }
  if (parts[0] === "weekly" && parts.length === 3 && /^\d$/.test(parts[1])) {
    const weekday = normalizeWeekday(Number(parts[1]));
    const time = normalizeTime(parts[2]);
    if (weekday !== null && time) return { mode: "weekly", weekday, time };
  }
  const legacyDaily = /^daily-(\d{1,2})$/.exec(raw);
  if (legacyDaily) {
    const time = normalizeTime(`${legacyDaily[1]}:00`);
    if (time) return { mode: "daily", time };
  }
  const legacyWeekly = /^weekly-([a-z]{3})$/.exec(raw);
  if (legacyWeekly) {
    const weekday = LEGACY_DAYS.indexOf(legacyWeekly[1]);
    if (weekday >= 0) return { mode: "weekly", weekday, time: DEFAULT_TIME };
  }
  return { mode: "manual" };
}
