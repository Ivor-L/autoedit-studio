import { DEFAULT_EDIT_CHOICES, type EditChoices } from "../autoedit/EditOptions";
import type { PresetDetail } from "../autoedit/engine";
import type { Inspiration } from "./cloud";
import { currentFactory, patchProject, type WorkReference } from "./store";

export interface ReferenceEditSuggestion {
  patch: Partial<EditChoices>;
  presetId?: string;
  matched: Array<"rhythm" | "subtitle">;
  unsupported: Array<"rhythm" | "subtitle">;
  changesPerMinute?: number;
}

type Visual = { avgShotSec: number; cuts: number; subtitleStyle: string };
const subtitleTraits = (text: string) => new Set([
  ...(/(?:serif|衬线|宋体)/i.test(text) && !/(?:sans|无衬线)/i.test(text) ? ["serif"] : []),
  ...(/(?:sans|无衬线|黑体)/i.test(text) ? ["sans"] : []),
  ...(/(?:white|白)/i.test(text) ? ["white"] : []),
  ...(/(?:yellow|黄)/i.test(text) ? ["yellow"] : []),
  ...(/(?:outline|stroke|描边)/i.test(text) ? ["outline"] : []),
]);
function presetTraits(preset: PresetDetail): Set<string> {
  const caption = preset.caption?.value;
  const traits = subtitleTraits([preset.title, preset.summary, ...(preset.tags ?? []), preset.jianying?.captionFont, caption?.font].filter(Boolean).join(" "));
  if (caption?.color?.toLowerCase() === "#ffffff") traits.add("white");
  if (["#ffff00", "#ffd700", "#ffde00"].includes(caption?.color?.toLowerCase() ?? "")) traits.add("yellow");
  if ((caption?.stroke?.width ?? 0) > 0) traits.add("outline");
  return traits;
}

/** Existing edit requests support a preset, not arbitrary per-job subtitle/rhythm fields.
 * Match actual preset detail capabilities; never mutate a shared preset to mimic a reference. */
export function referenceEditSuggestion(visual: Visual | undefined, mode: WorkReference["mode"], presets: readonly PresetDetail[],
  current: Partial<EditChoices>, protectedFields: readonly (keyof EditChoices)[] = []): ReferenceEditSuggestion {
  const empty: ReferenceEditSuggestion = { patch: {}, matched: [], unsupported: [] };
  if (!visual || mode === "topic") return empty;
  const targetRate = Number.isFinite(visual.avgShotSec) && visual.avgShotSec > 0 ? 60 / visual.avgShotSec : undefined;
  const wanted = subtitleTraits(visual.subtitleStyle ?? "");
  const hasSubtitle = Boolean(visual.subtitleStyle?.trim());
  const ranked = presets.filter(p => p && typeof p.id === "string").map(preset => {
    const rate = preset.rhythm?.changesPerMinute;
    const rhythm = Boolean(targetRate && rate && Number.isFinite(rate) && rate > 0 && Math.abs(Math.log(rate / targetRate)) <= Math.log(1.5));
    const traits = presetTraits(preset);
    const subtitle = wanted.size > 0 && [...wanted].every(trait => traits.has(trait));
    const score = (rhythm ? 1 : 0) + (subtitle ? 2 : 0);
    return { preset, rhythm, subtitle, score, distance: targetRate && rate && rate > 0 ? Math.abs(Math.log(rate / targetRate)) : Infinity };
  }).filter(item => item.score > 0).sort((a, b) => b.score - a.score || a.distance - b.distance || a.preset.id.localeCompare(b.preset.id));
  const best = ranked[0];
  const matched: ReferenceEditSuggestion["matched"] = [...(best?.rhythm ? ["rhythm" as const] : []), ...(best?.subtitle ? ["subtitle" as const] : [])];
  return { patch: best && !protectedFields.includes("preset") && best.preset.id !== current.preset ? { preset: best.preset.id } : {},
    ...(best ? { presetId: best.preset.id } : {}), matched,
    unsupported: [...(targetRate && !best?.rhythm ? ["rhythm" as const] : []), ...(hasSubtitle && !best?.subtitle ? ["subtitle" as const] : [])],
    ...(targetRate ? { changesPerMinute: Math.round(targetRate * 10) / 10 } : {}) };
}

/** Attach-time default only. Existing user setup wins; no paid request or preset mutation. */
export function applyReferenceEditPrefill(projectId: string, inspiration: Inspiration, presets: readonly PresetDetail[],
  explicitFields?: readonly (keyof EditChoices)[]): ReferenceEditSuggestion | null {
  const project = currentFactory().projects.find(item => item.id === projectId);
  if (!project?.reference || project.reference.inspirationId !== inspiration.id || inspiration.breakdownStatus !== "ready") return null;
  const current = project.editSetup ?? project.editChoices ?? {};
  const protectedFields = explicitFields ?? (project.editSetup?.preset || project.editChoices?.preset ? ["preset"] : []);
  const result = referenceEditSuggestion(inspiration.breakdown?.visual, project.reference.mode, presets, current, protectedFields);
  // Defaults are unarmed editSetup only. Never write editChoices (legacy auto-edit consent).
  if (Object.keys(result.patch).length) patchProject(projectId, { editSetup: { ...DEFAULT_EDIT_CHOICES, preset: null, ...current, ...result.patch } });
  return result;
}
