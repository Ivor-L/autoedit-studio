import type { ScriptVersion } from "./cloud";
import type { ScriptDraft } from "./store";

/** A bounded frozen recovery option, independent of any style-learning decision. */
export function keepScriptSnapshot(versions: ScriptVersion[], draft: ScriptDraft): ScriptVersion[] {
  if (!draft.body.trim()) return versions.slice(-12);
  const snapshot: ScriptVersion = { title: typeof draft.title === "string" ? draft.title : "", script: draft.body,
    ...(draft.titles ? { titles: [...draft.titles] } : {}),
    ...(draft.recordingProvenance ? { provenance: { ...draft.recordingProvenance } } : {}) };
  const same = (item: ScriptVersion) => item.script === snapshot.script && item.title === snapshot.title
    && JSON.stringify(item.titles) === JSON.stringify(snapshot.titles) && JSON.stringify(item.provenance) === JSON.stringify(snapshot.provenance);
  return [...versions.filter(item => !same(item)), snapshot].slice(-12);
}
export function preserveScriptBody(current: ScriptDraft | undefined, next: ScriptDraft, baseline?: ScriptDraft): ScriptDraft {
  if (!current || current.body === next.body) return next;
  return { ...next, versions: keepScriptSnapshot(next.versions ?? current.versions ?? [], baseline?.id === current.id ? baseline : current) };
}
