// Source metadata is distinct from collection time; unknown is never a manufactured zero.
import type { Inspiration } from "./cloud";

export const METRIC_KEYS = ["likes", "collects", "comments", "shares"] as const;
export type SourceSort = "recent" | "published" | "likes" | "collects";
export function metricValue(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : null;
}
export function formatMetric(value: unknown, locale: string): string {
  const count = metricValue(value);
  return count === null ? "—" : new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 }).format(count);
}
export function publicationTime(value: unknown): number | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const text = value.trim();
  const stamp = /^(?:\d{10}|\d{13})$/.test(text) ? Number(text) * (text.length === 10 ? 1000 : 1)
    : /^\d{4}-\d{2}-\d{2}(?:T| |$)/.test(text) ? Date.parse(text) : NaN;
  return Number.isFinite(stamp) && stamp > 0 ? stamp : null;
}
export function publicationDate(value: unknown, locale: string): { dateTime: string; text: string } | null {
  const stamp = publicationTime(value);
  if (stamp === null) return null;
  const date = new Date(stamp);
  return { dateTime: date.toISOString(), text: new Intl.DateTimeFormat(locale, { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "UTC" }).format(date) };
}
export function sourceResults(items: Inspiration[], query: string, order: SourceSort): Inspiration[] {
  const term = query.trim().toLocaleLowerCase();
  const filtered = items.filter((item) => !term || [item.title, item.author, item.body, item.sourceLabel].some((value) => value?.toLocaleLowerCase().includes(term)));
  if (order === "recent") return filtered;
  return filtered.map((item, index) => ({ item, index })).sort((a, b) => {
    const left = order === "published" ? publicationTime(a.item.publishedAt) : metricValue(a.item[order]);
    const right = order === "published" ? publicationTime(b.item.publishedAt) : metricValue(b.item[order]);
    return (right ?? -1) - (left ?? -1) || a.index - b.index;
  }).map(({ item }) => item);
}
