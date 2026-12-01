// Taking in the answer of a local-agent write run: one transaction that selects the new draft,
// keeps it among the options, saves its publishing text and records the step notes and check.
import type { ScriptCheckResult } from "./scriptCheck";
import { transactFactory, type FactoryState, type PublishCopy } from "./store";
import type { ScriptVersion } from "./cloud";

export interface WriteAnswer {
  title: string;
  titles?: string[];
  script: string;
  angle?: string;
  anchor?: string;
  summary?: string;
}

export function applyWriteAnswer(state: FactoryState, projectId: string, answer: WriteAnswer,
  publish: PublishCopy | null, check: ScriptCheckResult, at: string): FactoryState {
  const project = state.projects.find((item) => item.id === projectId);
  if (!project) return state;
  const script = state.scripts.find((item) => item.id === project.scriptId);
  const version: ScriptVersion = { title: answer.title, script: answer.script, ...(answer.titles?.length === 5 ? { titles: answer.titles } : {}) };
  const scripts = script ? state.scripts.map((item) => {
    if (item.id !== script.id) return item;
    const previous = item.versions ?? [];
    const versions = previous.some((value) => value.script === version.script) ? previous : [...previous, version].slice(-12);
    return { ...item, title: answer.title, ...(version.titles ? { titles: version.titles } : {}), body: answer.script, mode: "ai" as const, versions, updatedAt: at };
  }) : state.scripts;
  const topicNote = [answer.angle, answer.anchor ? `背书：${answer.anchor}` : ""].filter(Boolean).join(" · ");
  const projects = state.projects.map((item) => item.id !== projectId ? item : {
    ...item,
    updatedAt: at,
    writeRequest: undefined,
    ...(publish?.platforms.length ? { publishCopy: { platforms: publish.platforms } } : {}),
    stepNotes: {
      ...item.stepNotes,
      ...(topicNote ? { topic: { summary: topicNote.slice(0, 300), at } } : {}),
      ...(answer.summary ? { script: { summary: answer.summary.slice(0, 300), at } } : {}),
    },
    scriptCheck: { ok: check.ok, issues: check.issues, at },
  });
  return { ...state, scripts, projects };
}

export function adoptWriteAnswer(projectId: string, answer: WriteAnswer, publish: PublishCopy | null, check: ScriptCheckResult): void {
  const at = new Date().toISOString();
  transactFactory((state) => applyWriteAnswer(state, projectId, answer, publish, check, at));
}
