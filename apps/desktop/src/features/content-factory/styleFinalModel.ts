import type { StyleFinalInput } from "@pi-desktop/shared";
export interface StyleFinalReceipt {
  id: string; reason: "presenter" | "manual" | "published"; accountId: string; styleName: string;
  input: StyleFinalInput; status: "pending" | "submitted" | "recorded" | "uncertain"; at: string;
}
export function normalizeStyleFinals(raw: unknown, projectId: string): StyleFinalReceipt[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is StyleFinalReceipt => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return false;
    const bounded = (value: unknown, max: number) => typeof value === "string" && value.length > 0 && value.length <= max;
    const input = item.input;
    return bounded(item.id, 500) && ["presenter", "manual", "published"].includes(item.reason) && bounded(item.accountId, 200)
      && bounded(item.styleName, 80) && ["pending", "submitted", "recorded", "uncertain"].includes(item.status)
      && bounded(item.at, 100) && Number.isFinite(Date.parse(item.at)) && input && typeof input === "object" && input.projectId === projectId
      && bounded(input.text, 200000) && typeof input.title === "string" && input.title.length <= 200 && typeof input.platform === "string" && input.platform.length <= 80
      && ["own-script", "own-recording", "ai"].includes(input.source) && (input.aiDraft === undefined || bounded(input.aiDraft, 200000))
      && (input.source !== "ai" || bounded(input.aiDraft, 200000)) && (input.publishedUrl === undefined || typeof input.publishedUrl === "string" && input.publishedUrl.length <= 2048 && /^https?:\/\//.test(input.publishedUrl));
  }).slice(-8);
}
