import type { UiMessage } from "@pi-desktop/shared";

export interface WorkTopicCandidate { title: string; angle: string; audience: string; anchor: string; summary: string }
export interface WorkTopicCandidates { signature: string; options: WorkTopicCandidate[] }
const fields = ["title", "angle", "audience", "anchor", "summary"] as const;
export function isWorkTopicCandidates(value: unknown): value is WorkTopicCandidates {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const batch = value as Record<string, unknown>;
  return typeof batch.signature === "string" && batch.signature.length <= 100000 && !!checkedTopicOptions(batch.options);
}
export function checkedTopicOptions(value: unknown): WorkTopicCandidate[] | null {
  if (!Array.isArray(value) || value.length < 2 || value.length > 3) return null;
  const options: WorkTopicCandidate[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item) || Object.keys(item).some(key => !fields.includes(key as typeof fields[number]))
      || !fields.every(key => typeof item[key] === "string" && item[key].length <= 2000) || !item.title.trim() || !item.angle.trim()) return null;
    options.push(Object.fromEntries(fields.map(key => [key, item[key].trim()])) as unknown as WorkTopicCandidate);
  }
  return new Set(options.map(item => item.title.replace(/\s+/g, "").toLocaleLowerCase())).size === options.length ? options : null;
}
/** Only the complete top-level assistant result is data; ownership is checked by the local sender. */
export function parseWorkTopicCandidates(message: UiMessage, running: boolean): WorkTopicCandidate[] | null {
  if (running || message.role !== "assistant" || message.status !== "complete" || message.error || message.isError
    || message.parentToolCallId || message.toolName || message.toolCallId || message.outputTruncated || message.content.length > 100000) return null;
  const blocks = [...message.content.matchAll(/^```nexcut-topics\r?\n([\s\S]*?)\r?\n```[ \t]*$/gm)];
  if (blocks.length !== 1) return null;
  try { const value = JSON.parse(blocks[0][1]); return value && Object.keys(value).length === 1 ? checkedTopicOptions(value.candidates) : null; }
  catch { return null; }
}
