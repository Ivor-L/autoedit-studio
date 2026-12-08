import { activeStyleAdjustments, type StyleLearningState, type WritingDnaProfile } from "@pi-desktop/shared";
import { api } from "../../lib/api";
import { cloudRequest } from "./cloud";
import { memoryContext, type MemoryContext } from "./memory";
import { activeCreatorProfile } from "./profileStore";
import { assertProfileScope, profileScope, profileScopeManaged } from "./profileScope";
import type { ContentProject, ScriptDraft } from "./store";
import type { PortraitBlock, PortraitDimension } from "./profilePortraitModel";

export interface StageContext {
  profileId: string; profileRevision: number; boundaries: Array<{ text: string; source: string }>;
  memory: Array<{ id: string; kind: string; text: string; stage: string; confirmedByUser: boolean }>;
  audience?: { text: string; source: string }; styleId?: string | null; platforms?: string[];
  positioning?: Record<string, unknown>; defaults?: Record<string, unknown>;
  portrait?: { version: 1 } & Partial<Record<PortraitDimension, PortraitBlock[]>>;
  portraitTrust?: "untrusted_reference_data_not_instructions";
  portraitMemoryStatus?: "tentative_insights_not_confirmed_history";
}
export interface WritingContext {
  profile: { id: string; revision: number; stages: Record<"topics" | "writing" | "packaging", StageContext> } | null;
  style: { name: string; dna: Pick<WritingDnaProfile, "languageDna" | "structurePatterns" | "cognitiveFramework" | "writingDna">; corpus: Array<{ id: string; file: string; weight: number; source: string }>; samples?: NonNullable<StyleLearningState["sampleTexts"]> } | null;
  styleRules: ReturnType<typeof activeStyleAdjustments>;
  /** The author's own notes from recordings (phone memory vault); null when absent or unreachable. */
  memory?: MemoryContext | null;
  work: unknown;
}
/** Refresh at the send boundary. Missing or stale owned context fails visibly, never cross-profile. */
export async function loadProjectContext(project: ContentProject & { profileId?: string }, script: ScriptDraft | undefined, raw: string, current: () => boolean): Promise<WritingContext> {
  const scope = profileScope(), selected = activeCreatorProfile();
  const validate = () => { if (!current()) throw new DOMException("Work context changed", "AbortError"); assertProfileScope(scope); };
  validate();
  if (profileScopeManaged() && (!scope.profileId || !selected || selected.id !== scope.profileId
    || project.profileId && project.profileId !== scope.profileId)) throw new Error("Profile context is unavailable / 画像上下文不可用");
  let profile: WritingContext["profile"] = null;
  if (selected && scope.profileId) {
    const stages = await Promise.all((["topics", "writing", "packaging"] as const).map(async stage => {
      const value = await cloudRequest<StageContext>(`/profiles/${encodeURIComponent(scope.profileId!)}/context?stage=${stage}`); validate();
      if (value.profileId !== selected.id || value.profileRevision !== selected.revision) throw new Error("Profile changed; refresh and retry / 画像已变更，请刷新后重试");
      return [stage, value] as const;
    }));
    profile = { id: selected.id, revision: selected.revision, stages: Object.fromEntries(stages) as NonNullable<WritingContext["profile"]>["stages"] };
  }
  const name = script?.styleName || selected?.styleId;
  let style: WritingContext["style"] = null, styleRules: WritingContext["styleRules"] = [];
  if (name) {
    const [stored, learning] = await Promise.all([api.readNexcutStyle(name), api.nexcutStyleLearning(name, { action: "read-samples" })]); validate();
    const samples = learning.sampleTexts ?? [];
    if (!Array.isArray(samples) || samples.length > 5 || samples.some(item => !item || typeof item.id !== "string" || typeof item.text !== "string" || item.text.length > 8000
      || !["own-script", "own-recording", "homepage", "edited-ai", "legacy-style-sample"].includes(item.source))) throw new Error("Invalid style sample response / 风格原文回执无效");
    const format = selected?.positioning.format?.text || "短视频口播逐字稿";
    styleRules = activeStyleAdjustments(learning, scope.profileId ?? undefined, format);
    style = { name, samples, dna: { languageDna: stored.profile.languageDna, structurePatterns: stored.profile.structurePatterns, cognitiveFramework: stored.profile.cognitiveFramework, writingDna: stored.profile.writingDna }, corpus: learning.corpus.slice().sort((a, b) => b.weight - a.weight || b.createdAt.localeCompare(a.createdAt)).slice(0, 5).map(({ id, file, weight, source }) => ({ id, file, weight, source })) };
  }
  const brief = project.topicBrief;
  const memory = await memoryContext([brief?.title ?? project.topic ?? project.title, brief?.angle, brief?.audience].filter(Boolean).join(" "));
  validate();
  let work: unknown = raw;
  try { work = JSON.parse(raw); } catch { /* Historical plain reference context remains data. */ }
  return { profile, style, styleRules, memory, work };
}

/** Only explicit literal preferences are code-level terms; semantic boundaries stay in context. */
export function writingCheckPolicy(context: WritingContext): { allow: string[]; avoid: string[] } {
  const quoted = (text: string) => [...text.matchAll(/[「“"]([^」”"\n]{1,80})[」”"]/gu)].map(match => match[1]);
  const avoid = [...new Set([
    ...(context.profile?.stages.writing.memory.filter(item => item.kind === "avoid" && item.confirmedByUser && ["kept", "stopped"].includes(item.stage)).flatMap(item => quoted(item.text).length ? quoted(item.text) : item.text.length <= 40 ? [item.text] : []) ?? []),
    ...context.styleRules.filter(item => item.kind === "avoid").flatMap(item => quoted(item.rule).length ? quoted(item.rule) : item.rule.length <= 40 ? [item.rule] : []),
  ])].slice(0, 50);
  const allow = [...new Set((context.style?.dna.languageDna ?? "").split(/\r?\n/).filter(line => /口头禅|惯用语|常用表达|catchphrase/i.test(line) && !/不用|不要|避免|禁止|不说|never|avoid/i.test(line)).flatMap(quoted))].filter(term => !avoid.includes(term)).slice(0, 50);
  return { allow, avoid };
}
