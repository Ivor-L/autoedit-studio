import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "../../components/ui";
import type { useEditChoices } from "../autoedit/EditOptions";
import { ENGINE, type PresetDetail } from "../autoedit/engine";
import { engineFetch } from "../autoedit/engine-client";
import { cloud } from "./cloud";
import type { ContentProject } from "./store";
import { referenceEditSuggestion } from "./WorkReferenceEdit";
import { profileScope, subscribeProfileScope } from "./profileScope";
import { useWorkText } from "./workText";

/** Explicit application preserves current user edits; unsupported observations stay visible. */
export function WorkReferenceEditPrefill({ project, edit }: { project: ContentProject; edit: ReturnType<typeof useEditChoices> }) {
  const tx = useWorkText();
  const scope = useSyncExternalStore(subscribeProfileScope, profileScope, profileScope);
  const [data, setData] = useState<{ key: string; inspiration: Awaited<ReturnType<typeof cloud.getInspiration>>; presets: PresetDetail[] }>();
  const [failed, setFailed] = useState(false);
  const id = project.reference?.inspirationId, mode = project.reference?.mode;
  const presetIds = (edit.presets.data ?? []).slice(0, 40).map(item => item.id).join("\n");
  const key = JSON.stringify([id, mode, scope.epoch]);
  useEffect(() => {
    setData(undefined); setFailed(false);
    if (!id || mode === "topic" || !presetIds) return;
    const controller = new AbortController();
    void (async () => {
      const inspiration = await cloud.getInspiration(id, controller.signal);
      const presets: PresetDetail[] = [];
      const ids = presetIds.split("\n");
      // Bounded read-only capability lookup; no preset PATCH or generation request.
      for (let start = 0; start < ids.length; start += 4) {
        const batch = await Promise.all(ids.slice(start, start + 4).map(async presetId => {
          const response = await engineFetch(`${ENGINE}/api/presets/${encodeURIComponent(presetId)}`, { signal: controller.signal });
          if (!response.ok) return null;
          const detail: PresetDetail = await response.json();
          return detail?.id === presetId ? detail : null;
        }));
        if (controller.signal.aborted) return;
        presets.push(...batch.filter((item): item is PresetDetail => Boolean(item)));
      }
      if (!controller.signal.aborted) setData({ key, inspiration, presets });
    })().catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [id, mode, presetIds, key]);
  if (!id || mode === "topic") return null;
  const current = data?.key === key ? data : undefined;
  const visual = current?.inspiration?.breakdownStatus === "ready" ? current.inspiration.breakdown?.visual : undefined;
  if (!visual) return failed ? <p role="status">{tx.referencePrefillFailed}</p> : null;
  const result = referenceEditSuggestion(visual, mode ?? "structure", current?.presets ?? [], edit.choices);
  const preset = current?.presets.find(item => item.id === result.presetId);
  return <section className="work-reference-prefill" aria-label={tx.referenceEdit}>
    <strong>{tx.referenceEdit}</strong><p>{visual.avgShotSec > 0 ? `${tx.averageShot}: ${visual.avgShotSec}s · ` : ""}{visual.subtitleStyle}</p>
    {preset ? <><p>{tx.matchingPreset}: {preset.title}</p><Button size="sm" disabled={!Object.keys(result.patch).length} data-action="apply-reference-edit"
      onClick={() => edit.change(result.patch)}>{edit.choices.preset === preset.id ? tx.completed : tx.applyReferencePreset}</Button></> : null}
    {result.unsupported.length ? <p>{tx.unsupportedReferenceEdit}</p> : null}
    <small>{tx.referencePresetOnly}</small>
  </section>;
}
