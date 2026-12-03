import type { Inspiration } from "./cloud";
import { checkedBreakdownAdmission } from "./breakdown";
import { belongsToProfile } from "./profileScope";

export const sourceRunning = (source: Inspiration) => ["fetching", "transcribing", "analyzing"].includes(source.breakdownStatus || "");
/** Initial/read failures remain observable; settled lists do not need a permanent timer. */
export const sourcePolling = (sources: Inspiration[] | null, error: unknown) => sources === null || !!error || sources.some(sourceRunning);

export function checkedSourceCard(value: unknown, sourceId?: string): Inspiration {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid source receipt / 来源回执无效");
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || !row.id.trim() || (sourceId !== undefined && row.id !== sourceId)
    || typeof row.title !== "string" || !(row.body === null || typeof row.body === "string") || typeof row.sourceType !== "string"
    || typeof row.breakdownStatus !== "string" || !["fetching", "transcribing", "analyzing", "credits", "no_content", "failed", "ready"].includes(row.breakdownStatus)
    || (row.profileId !== undefined && typeof row.profileId !== "string")
    || !belongsToProfile(row)) throw new Error("Invalid source receipt / 来源回执无效");
  return { ...value, body: row.body ?? "" } as Inspiration;
}

export function checkedLinkCapture(value: unknown): Inspiration {
  const row = value && typeof value === "object" ? value as Record<string, unknown> : null;
  const source = checkedSourceCard(row?.inspiration);
  checkedBreakdownAdmission(value, source.id);
  return source;
}

/** Exact already-scoped URL identity; never infer two unrelated platform links are equal. */
export function existingLinkSource(sources: Inspiration[], url: string): Inspiration | undefined {
  return sources.find(source => belongsToProfile(source) && source.sourceUrl === url);
}
