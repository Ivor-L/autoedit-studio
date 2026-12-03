export interface ScriptSegmentMapping { paragraphIndex: number; referenceSegmentIndex: number; reason: string }
export interface MappingContext { script: string; segments: readonly { role: string; summary: string; start?: number; end?: number }[] }
export const scriptMappingParagraphs = (script: string) => script.split(/\n\s*\n/).map(value => value.trim()).filter(Boolean);

/** Exact zero-based indexes into final-body paragraphs/reference segments; invalid mappings fail closed. */
export function parseScriptSegmentMappings(value: unknown, context?: MappingContext): ScriptSegmentMapping[] | null {
  if (!Array.isArray(value) || value.length > 200) return null;
  const paragraphs = context ? scriptMappingParagraphs(context.script) : undefined;
  const seen = new Set<number>(), out: ScriptSegmentMapping[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const row = item as Record<string, unknown>;
    if (Object.keys(row).some(key => !["paragraphIndex", "referenceSegmentIndex", "reason"].includes(key))) return null;
    const paragraphIndex = row.paragraphIndex, referenceSegmentIndex = row.referenceSegmentIndex;
    if (!Number.isInteger(paragraphIndex) || typeof paragraphIndex !== "number" || paragraphIndex < 0 || paragraphIndex >= 200
      || !Number.isInteger(referenceSegmentIndex) || typeof referenceSegmentIndex !== "number" || referenceSegmentIndex < 0 || referenceSegmentIndex >= 100
      || typeof row.reason !== "string" || !row.reason.trim() || row.reason.length > 500 || seen.has(paragraphIndex)
      || context && (paragraphIndex >= paragraphs!.length || referenceSegmentIndex >= context.segments.length)) return null;
    seen.add(paragraphIndex);
    out.push({ paragraphIndex, referenceSegmentIndex, reason: row.reason.trim() });
  }
  return out.sort((a, b) => a.paragraphIndex - b.paragraphIndex);
}

/** This is a proportional structural guide, not a semantic/model verdict. */
export function proportionalScriptMappings(context: MappingContext): ScriptSegmentMapping[] {
  const paragraphs = scriptMappingParagraphs(context.script);
  if (!paragraphs.length || !context.segments.length || paragraphs.length > 200 || context.segments.length > 100) return [];
  const weights = context.segments.map(segment => Number.isFinite(segment.start) && Number.isFinite(segment.end) && segment.end! > segment.start!
    ? segment.end! - segment.start! : 1);
  const totalSegments = weights.reduce((a, b) => a + b, 0), totalText = paragraphs.reduce((sum, paragraph) => sum + Array.from(paragraph).length, 0);
  let consumed = 0;
  return paragraphs.map((paragraph, paragraphIndex) => {
    const size = Array.from(paragraph).length, midpoint = (consumed + size / 2) / totalText;
    consumed += size;
    let sum = 0, referenceSegmentIndex = weights.length - 1;
    for (let i = 0; i < weights.length; i++) { sum += weights[i] / totalSegments; if (midpoint <= sum) { referenceSegmentIndex = i; break; } }
    return { paragraphIndex, referenceSegmentIndex, reason: "proportional-structure-guide" };
  });
}

/** Parent parser/prompt integration contract: source text is a snapshot so later manual edits cannot reuse stale indexes. */
export const referenceSegmentsKey = (segments: MappingContext["segments"]) => JSON.stringify(segments.map(({ role, summary, start, end }) => [role, summary, start ?? null, end ?? null]));
export interface WorkCorrespondenceOutput { script: string; referenceId: string; referenceSegmentsKey: string; segmentMappings: ScriptSegmentMapping[] }
export const SEGMENT_MAPPING_PROMPT = "When a structural reference is present, add segmentMappings:[{paragraphIndex:0,referenceSegmentIndex:0,reason:'structural role used'}] to nexcut-script. Both indexes are zero-based; paragraphs are final script blocks separated by blank lines. Map only observed correspondences, never claim factual or semantic proof. Return mapping reasons, not copied reference sentences.";

export function createWorkCorrespondenceOutput(script: string, referenceId: string, segments: MappingContext["segments"], value: unknown): WorkCorrespondenceOutput | null {
  const segmentMappings = parseScriptSegmentMappings(value, { script, segments });
  return segmentMappings ? { script, referenceId, referenceSegmentsKey: referenceSegmentsKey(segments), segmentMappings } : null;
}
