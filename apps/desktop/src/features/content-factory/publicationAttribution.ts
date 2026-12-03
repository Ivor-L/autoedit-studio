import { currentFactory, type ContentProject, type ScriptDraft } from "./store";
import { workTopic } from "./WorkModel";

/** Freeze actual selected publication evidence, never an unused generated opening. */
export function publicationAttribution(project: ContentProject, scripts: ScriptDraft[] = currentFactory().scripts): Record<string, unknown> {
  const script = scripts.find(item => item.id === project.scriptId && (!item.projectId || item.projectId === project.id));
  const opening = script?.body.trim().split(/\r?\n\s*\r?\n/, 1)[0]?.slice(0, 2000);
  return structuredClone({ topic: workTopic(project),
    ...(script?.title.trim() ? { title: script.title.trim().slice(0, 300) } : {}),
    ...(opening ? { opening } : {}),
    ...(project.presenterMode !== "recorded" && !project.recordedVideo && project.avatarId ? { avatarId: project.avatarId } : {}),
    ...(project.editChoices?.preset ? { presetId: project.editChoices.preset } : {}),
    ...(project.steps ? { steps: project.steps } : {}),
    ...(project.publishCopy ? { publishCopy: project.publishCopy } : {}) });
}
