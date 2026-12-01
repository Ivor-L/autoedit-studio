import type { WritingDnaProfile } from "./nexcut-local.js";

export type StyleAdjustmentKind = "word" | "sentence" | "structure" | "tone" | "avoid";
export type StyleAdjustmentSource = "style-chat" | "edit-chat" | "edit-diff" | "pick" | "redistill";
export interface StyleAdjustment {
  id: string;
  rule: string;
  kind: StyleAdjustmentKind;
  example?: { before: string; after: string };
  source: StyleAdjustmentSource;
  evidence: { refId: string; platform: string; at: string }[];
  stage: "observed" | "kept" | "stopped";
  scope: "all" | { profileId: string };
  createdAt: string;
  updatedAt: string;
}
export interface StyleCorpusEntry {
  id: string;
  projectId: string;
  source: "own-script" | "own-recording" | "homepage" | "edited-ai";
  file: string;
  weight: number;
  editRatio: number | null;
  publishedUrl?: string;
  createdAt: string;
}
/** Direct version preference, not an inferred rule, final text or edit-ratio sample. */
export interface StylePickSignal {
  id: string;
  projectId: string;
  platform: string;
  source: "pick";
  chosen: { title: string; text: string };
  rejected: { title: string; text: string };
  at: string;
}
export interface StyleEditSignal {
  projectId: string;
  platform: string;
  ratio: number;
  exact: boolean;
  adoptedVersionId?: string;
  at: string;
}
export interface StyleDnaCandidate {
  id: string;
  profile: WritingDnaProfile;
  summary: string;
  corpusIds: string[];
  conflicts: string[];
  createdAt: string;
}
export interface StyleDnaVersion {
  id: string;
  summary: string;
  createdAt: string;
}
export interface StyleLearningState {
  version: 1;
  /** Ephemeral, bounded sample text returned only by the read-samples operation. */
  sampleTexts?: Array<{ id: string; text: string; source: StyleCorpusEntry["source"] | "legacy-style-sample" }>;
  adjustments: StyleAdjustment[];
  corpus: StyleCorpusEntry[];
  editSignals: StyleEditSignal[];
  pickSignals?: StylePickSignal[];
  acknowledgedProjects: string[];
  lastDistilledAt: string | null;
  distilledCorpusIds: string[];
  candidate: StyleDnaCandidate | null;
  versions: StyleDnaVersion[];
  /** Bound conversation, not an authorization to run paid inference. */
  sessionId?: string;
  sessionAccountId?: string;
  sessionWorkspacePath?: string;
  editAnalyses?: Array<{ projectId: string; platform: string; sessionId: string; accountId: string; workspacePath: string; startedAt: string; status: "submitted" | "completed" | "failed" }>;
  redistillation?: { sessionId: string; accountId: string; workspacePath: string; corpusSignature: string; startedAt: string; status: "submitted" | "completed" | "failed" };
}
export interface StyleFinalInput {
  projectId: string;
  platform: string;
  text: string;
  title: string;
  source: "own-script" | "own-recording" | "homepage" | "ai";
  aiDraft?: string;
  adoptedVersionId?: string;
  publishedUrl?: string;
}
export type StyleLearningCommand =
  | { action: "read" }
  | { action: "read-samples" }
  | { action: "record-final"; input: StyleFinalInput }
  | { action: "record-pick"; input: Omit<StylePickSignal, "at"> }
  | { action: "propose-adjustment"; input: Pick<StyleAdjustment, "rule" | "kind" | "source" | "scope" | "example"> & { refId: string; platform: string } }
  | { action: "set-adjustment"; id: string; stage: "kept" | "stopped"; confirmed: true }
  | { action: "propose-dna"; input: { profile: WritingDnaProfile; summary: string; corpusIds: string[]; conflicts: string[] } }
  | { action: "adopt-dna"; id: string; confirmed: true }
  | { action: "rollback-dna"; id: string; confirmed: true }
  | { action: "edit-analysis-state"; input: NonNullable<StyleLearningState["editAnalyses"]>[number] }
  | { action: "redistillation-state"; input: NonNullable<StyleLearningState["redistillation"]> }
  | { action: "bind-session"; sessionId: string; accountId: string; workspacePath: string };

/** Bounded exact character edit distance. A lower bound is never enough to admit AI text as corpus. */
export function styleEditRatio(before: string, after: string): { ratio: number; exact: boolean } {
  const left = Array.from(before.normalize("NFC"));
  const right = Array.from(after.normalize("NFC"));
  const denominator = Math.max(left.length, right.length);
  if (!denominator) return { ratio: 0, exact: true };
  let start = 0;
  while (start < Math.min(left.length, right.length) && left[start] === right[start]) start++;
  let endLeft = left.length; let endRight = right.length;
  while (endLeft > start && endRight > start && left[endLeft - 1] === right[endRight - 1]) { endLeft--; endRight--; }
  const a = left.slice(start, endLeft); const b = right.slice(start, endRight);
  if (!a.length || !b.length) return { ratio: Math.max(a.length, b.length) / denominator, exact: true };
  if (a.length * b.length > 4_000_000) return { ratio: Math.abs(a.length - b.length) / denominator, exact: false };
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = new Array<number>(b.length + 1); current[0] = i;
    for (let j = 1; j <= b.length; j++) current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + Number(a[i - 1] !== b[j - 1]));
    previous = current;
  }
  return { ratio: previous[b.length] / denominator, exact: true };
}

export function styleNeedsRedistillation(state: StyleLearningState, now = new Date()): boolean {
  const fresh = state.corpus.filter(entry => !state.distilledCorpusIds.includes(entry.id));
  const elapsed = state.lastDistilledAt ? now.getTime() - new Date(state.lastDistilledAt).getTime() : Infinity;
  const signature = fresh.map(item => item.id).sort().join(",");
  return !state.candidate && state.redistillation?.corpusSignature !== signature && fresh.length >= 5 && elapsed >= 7 * 86_400_000;
}
export function styleAdjustmentNeedsConfirmation(adjustment: StyleAdjustment): boolean {
  if (adjustment.stage !== "observed") return false;
  return Object.values(adjustment.evidence.reduce<Record<string, Set<string>>>((groups, evidence) => {
    (groups[evidence.platform] ??= new Set()).add(evidence.refId); return groups;
  }, {})).some(refs => refs.size >= 3);
}
const STYLE_FORMATS = [
  /口播|逐字稿|短视频|spoken|short[- ]?video|voiceover/i,
  /长文|文章|公众号|article|long[- ]?form|blog/i,
  /图文|小红书|carousel|social[- ]?post/i,
] as const;
/** Format hints rank confirmed rules, never authorize or discard them. Generic rules stay useful. */
function formatRelevance(rule: string, format: string): number {
  const targets = STYLE_FORMATS.filter(pattern => pattern.test(format));
  if (!targets.length) return 0;
  if (targets.some(pattern => pattern.test(rule))) return 2;
  return STYLE_FORMATS.some(pattern => pattern.test(rule)) ? 0 : 1;
}
export function activeStyleAdjustments(state: StyleLearningState, profileId?: string, format = ""): StyleAdjustment[] {
  return state.adjustments.filter(item => item.stage === "kept" && (item.scope === "all" || item.scope.profileId === profileId))
    .sort((a, b) => Number(b.kind === "avoid") - Number(a.kind === "avoid") || formatRelevance(b.rule, format) - formatRelevance(a.rule, format) || b.updatedAt.localeCompare(a.updatedAt)).slice(0, 20);
}
