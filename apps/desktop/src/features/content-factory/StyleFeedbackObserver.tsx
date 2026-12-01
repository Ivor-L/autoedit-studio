import { useEffect, useRef } from "react";
import type { StyleFinalInput } from "@pi-desktop/shared";
import { api } from "../../lib/api";
import { startStyleEditAnalysis } from "./styleEditAnalysis";
import { useFactory, type ContentProject, type ScriptDraft } from "./store";

/** Only accepted finals are learning signals; a generated option alone is not owned prose. */
export function styleFinalInput(project: ContentProject, script: ScriptDraft): StyleFinalInput | null {
  if (!script.styleName || !script.body.trim()) return null;
  const adopted = Boolean(project.presenterJobId || project.editJobId || project.publishRecords?.length
    || project.steps?.some(step => step.stage === "script" && step.status === "done"));
  if (!adopted) return null;
  const recording = script.recordingProvenance?.kind === "asr" && script.recordingProvenance.upload === project.recordedVideo?.upload
    && script.recordingProvenance.jobId === project.recordedVideo?.transcriptJobId;
  // Exact adopted identity wins over title. An unselected ASR candidate is not this draft's source.
  const generated = (script.versions ?? []).filter(version => !version.provenance);
  const aiDraft = recording ? undefined : script.adoptedAiDraft
    ?? generated.find(version => version.script === script.body)?.script
    ?? generated.slice().reverse().find(version => version.title === script.title)?.script ?? generated.at(-1)?.script;
  if (script.mode !== "own" && !aiDraft) return null;
  return {
    projectId: project.id, platform: project.publishRecords?.[0]?.platform ?? "", title: project.title, text: script.body,
    source: aiDraft ? "ai" : recording ? "own-recording" : "own-script", ...(aiDraft ? { aiDraft } : {}),
    ...(project.publishRecords?.find(record => record.url)?.url ? { publishedUrl: project.publishRecords.find(record => record.url)!.url } : {}),
  };
}
export function StyleFeedbackObserver({ accountId }: { accountId: string | null }) {
  const { state, status } = useFactory();
  const completed = useRef(new Map<string, string>()), generation = useRef(0);
  useEffect(() => { generation.current++; completed.current.clear(); }, [accountId]);
  useEffect(() => {
    if (!status.ready || !accountId) return;
    let active = true; const at = generation.current;
    const process = async () => {
      for (const project of state.projects) {
        if (!active || at !== generation.current) return;
        if ((project.accountId || project.artifactAccountId || project.calendarAccountId) && (project.accountId || project.artifactAccountId || project.calendarAccountId) !== accountId) continue;
        const script = state.scripts.find(item => item.id === project.scriptId);
        if (!script?.styleName) continue;
        const input = styleFinalInput(project, script); if (!input) continue;
        const key = `${accountId}:${script.styleName}:${project.id}`, signature = JSON.stringify(input);
        if (completed.current.get(key) === signature) continue;
        try {
          const learning = await api.nexcutStyleLearning(script.styleName, { action: "record-final", input });
          if (active && at === generation.current) await startStyleEditAnalysis(script.styleName, learning, input, accountId, () => active && at === generation.current);
          if (active && at === generation.current) completed.current.set(key, signature);
        } catch (error) {
          // The next real state change retries. Do not spin or hide an unsafe/missing library.
          console.warn("[nexcut] style feedback was not saved", error instanceof Error ? error.message : "unknown failure");
        }
      }
    };
    void process(); return () => { active = false; };
  }, [accountId, state, status.ready]);
  return null;
}
