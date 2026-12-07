import { preserveScriptBody } from "./scriptBodyHistory";
// Taking in the answer of a local-agent write run: one transaction that selects the new draft,
// keeps it among the options, saves its publishing text and records the step notes and check.
import type { ScriptCheckResult } from "./scriptCheck";
import { transactFactory, type FactoryState, type PublishCopy, type WorkStep } from "./store";
import type { ScriptVersion } from "./cloud";

export interface WriteAnswer {
  title: string;
  titles?: string[];
  script: string;
  angle?: string;
  anchor?: string;
  summary?: string;
  opening?: string;
  steps?: WorkStep[];
  altAngles?: string[];
  correspondence?: import("./WorkSegmentMappings").WorkCorrespondenceOutput;
}

export function applyWriteAnswer(state: FactoryState, projectId: string, answer: WriteAnswer,
  publish: PublishCopy | null, check: ScriptCheckResult, at: string): FactoryState {
  const project = state.projects.find((item) => item.id === projectId);
  if (!project) return state;
  const script = state.scripts.find((item) => item.id === project.scriptId);
  if (!script) return state;
  const grouped = publish ? [
    ...(publish.platforms.find(item => item.platform === "小红书")?.titles.slice(0, 3) ?? []),
    ...(publish.platforms.find(item => item.platform === "抖音")?.titles.slice(0, 1) ?? []),
  ] : null;
  const titles = grouped ?? answer.titles ?? [];
  const version: ScriptVersion = { title: answer.title, script: answer.script, ...(titles ? { titles } : {}) };
  const scripts = script ? state.scripts.map((item) => {
    if (item.id !== script.id) return item;
    const previous = item.versions ?? [];
    const versions = previous.some((value) => value.script === version.script) ? previous : [...previous, version].slice(-12);
    return preserveScriptBody(item, { ...item, title: answer.title, ...(version.titles ? { titles: version.titles } : {}), body: answer.script, adoptedAiDraft: answer.script, recordingProvenance: undefined, mode: "ai" as const, versions, updatedAt: at });
  }) : state.scripts;
  const topicNote = [answer.angle, answer.anchor ? `背书：${answer.anchor}` : ""].filter(Boolean).join(" · ");
  const returned = (stage: "topic" | "script") => answer.steps?.findLast(step => step.stage === stage)?.summary;
  const topicSummary = returned("topic") ?? topicNote;
  const scriptSummary = returned("script") ?? answer.summary ?? answer.title;
  const projects = state.projects.map((item) => item.id !== projectId ? item : {
    ...item,
    updatedAt: at,
    writeRequest: undefined,
    topicChanged: false,
    writeDetails: { opening: answer.opening, altAngles: answer.altAngles, ...(answer.correspondence ? { correspondence: answer.correspondence } : {}) },
    ...(item.topicBrief && (answer.angle || answer.anchor) ? { topicBrief: { ...item.topicBrief, ...(answer.angle ? { angle: answer.angle } : {}), ...(answer.anchor ? { anchor: answer.anchor } : {}) } } : {}),
    steps: [...(item.steps ?? []).filter(step => step.stage !== "topic" && step.stage !== "script"),
      { stage: "topic" as const, status: "done" as const, summary: topicSummary.slice(0, 300), at },
      { stage: "script" as const, status: "done" as const, summary: scriptSummary.slice(0, 300), outputRef: script.id, at, ...(item.steps?.find(step => step.stage === "script")?.startedAt ? { startedAt: item.steps.find(step => step.stage === "script")!.startedAt, completedAt: at } : {}) },
      // Text writing never completes presenter, editing or cover production.
    ],
    ...(publish?.platforms.length ? { publishCopy: { platforms: publish.platforms } } : {}),
    stepNotes: {
      ...item.stepNotes,
      ...(topicSummary ? { topic: { summary: topicSummary.slice(0, 300), at } } : {}),
      ...(scriptSummary ? { script: { summary: scriptSummary.slice(0, 300), at } } : {}),
    },
    scriptCheck: { ok: check.ok, issues: check.issues, at },
  });
  return { ...state, scripts, projects };
}

export function adoptWriteAnswer(projectId: string, answer: WriteAnswer, publish: PublishCopy | null, check: ScriptCheckResult): void {
  const at = new Date().toISOString();
  transactFactory((state) => applyWriteAnswer(state, projectId, answer, publish, check, at));
}
