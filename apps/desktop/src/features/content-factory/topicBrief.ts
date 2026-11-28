// Validate persisted recommendation snapshots without rewriting server-owned evidence.
import type { TopicBrief } from "./discovery";

const text = (value: unknown, max: number, required = true): value is string =>
  typeof value === "string" && value.length <= max && (!required || Boolean(value.trim()));
const lines = (value: unknown): value is string[] => Array.isArray(value) && value.length <= 12 && value.every((item) => text(item, 1000));

export function isTopicBrief(value: unknown): value is TopicBrief {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  if (item.version !== 1 || !Number.isInteger(item.directionRevision) || Number(item.directionRevision) < 1) return false;
  for (const key of ["recommendationId", "batchId", "directionId"]) if (!text(item[key], 160)) return false;
  for (const key of ["title", "angle", "audience", "goal", "platform", "format", "reason", "createdAt"]) {
    if (!text(item[key], key === "angle" || key === "reason" ? 3000 : 1000, !["goal", "format"].includes(key))) return false;
  }
  if (item.styleName !== undefined && !text(item.styleName, 100)) return false;
  if (!lines(item.outline) || !lines(item.missingEvidence) || !Array.isArray(item.sources) || !item.sources.length || item.sources.length > 8) return false;
  return item.sources.every((source: unknown) => {
    if (!source || typeof source !== "object" || Array.isArray(source)) return false;
    const row = source as Record<string, unknown>;
    return text(row.id, 160) && text(row.title, 1000) && text(row.platform, 32)
      && text(row.summary, 5000, false) && ["text", "title_only"].includes(String(row.evidence))
      && ["author", "publishedAt"].every((key) => row[key] === undefined || text(row[key], 1000, false))
      && (row.sourceUrl === undefined || (text(row.sourceUrl, 2000) && /^https?:\/\//i.test(row.sourceUrl)));
  });
}

export function snapshotTopicBrief(value: unknown): TopicBrief {
  if (!isTopicBrief(value)) throw new Error("Invalid recommendation brief");
  return structuredClone(value);
}
