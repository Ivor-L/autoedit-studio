// Cross-page workflows of the content factory: they create local drafts / projects, set
// the focus the next page opens with, and hand a finished presenter video to the editor.
// Every flow first waits for the stored document: the first load replaces the in-memory
// state, so an edit made before it finished would be lost.
import { createJob, ENGINE, type JobSummary, type PresetSummary } from "../autoedit/engine";
import type { Inspiration } from "./cloud";
import { goToPage } from "./shared";
import {
  ensureFactoryLoaded,
  newId,
  patchProject,
  setFactoryFocus,
  upsertProject,
  upsertScript,
  type ContentProject,
  type ScriptDraft,
} from "./store";

const now = () => new Date().toISOString();

/** Create (and save) an empty script draft. */
export async function createScriptDraft(init: Partial<Omit<ScriptDraft, "id" | "updatedAt">> = {}): Promise<ScriptDraft> {
  await ensureFactoryLoaded();
  const draft: ScriptDraft = { title: "", body: "", ...init, id: newId("script"), updatedAt: now() };
  upsertScript(draft);
  return draft;
}

/** 写文案 on an inspiration: a project that follows it, a linked draft, and the scripts page. */
export async function startScriptFromInspiration(item: Pick<Inspiration, "id" | "title">): Promise<{ projectId: string; scriptId: string }> {
  const title = item.title ?? "";
  const projectId = newId("project");
  const draft = await createScriptDraft({ title, inspirationId: item.id, inspirationTitle: title, projectId });
  upsertProject({ id: projectId, title, createdAt: now(), inspirationId: item.id, inspirationTitle: title, scriptId: draft.id });
  setFactoryFocus({ scriptId: draft.id });
  goToPage("scripts");
  return { projectId, scriptId: draft.id };
}

/** 用它写文案 on a writing style: a new draft with the style preselected. */
export async function startScriptWithStyle(styleName: string): Promise<string> {
  const draft = await createScriptDraft({ styleName });
  setFactoryFocus({ scriptId: draft.id });
  goToPage("scripts");
  return draft.id;
}

/** 做口播 from a draft: make sure a project follows it, then open the presenter form prefilled. */
export async function presenterFromScript(draft: ScriptDraft, projects: readonly ContentProject[]): Promise<string> {
  await ensureFactoryLoaded();
  let projectId = draft.projectId && projects.some((item) => item.id === draft.projectId) ? draft.projectId : "";
  if (!projectId) {
    projectId = newId("project");
    upsertProject({
      id: projectId,
      title: draft.title,
      createdAt: now(),
      inspirationId: draft.inspirationId,
      inspirationTitle: draft.inspirationTitle,
      scriptId: draft.id,
    });
    upsertScript({ ...draft, projectId });
  } else if (draft.title) {
    patchProject(projectId, { title: draft.title, scriptId: draft.id });
  }
  setFactoryFocus({ presenterScript: draft.body, presenterProjectId: projectId });
  goToPage("presenter");
  return projectId;
}

/** Record a submitted presenter job on the project it was made for. */
export async function recordPresenterJob(projectId: string, jobId: string): Promise<void> {
  await ensureFactoryLoaded();
  patchProject(projectId, { presenterJobId: jobId });
}

/** The project that follows a presenter job; jobs made outside the factory flow get a new one. */
export async function projectForPresenterJob(jobId: string, title: string, projects: readonly ContentProject[]): Promise<string> {
  await ensureFactoryLoaded();
  const existing = projects.find((item) => item.presenterJobId === jobId);
  if (existing) return existing.id;
  const id = newId("project");
  upsertProject({ id, title, createdAt: now(), presenterJobId: jobId });
  return id;
}

export type EditHandoffFailure = "unsupported" | "engine" | "preset" | "failed";

export class EditHandoffError extends Error {
  readonly kind: EditHandoffFailure;
  constructor(kind: EditHandoffFailure, message: string = kind) {
    super(message);
    this.name = "EditHandoffError";
    this.kind = kind;
  }
}

const LAST_PRESET_KEY = "autoedit.lastPreset";

/** The preset the smart-edit page would use: the last one picked there, else the first. */
export function pickPreset(presets: readonly Pick<PresetSummary, "id">[], last: string | null): string | null {
  if (last && presets.some((item) => item.id === last)) return last;
  return presets[0]?.id ?? null;
}

function lastPreset(): string | null {
  try { return globalThis.localStorage?.getItem(LAST_PRESET_KEY) ?? null; } catch { return null; }
}

async function engineJson<T>(path: string, init?: RequestInit): Promise<{ status: number; ok: boolean; body: T | null }> {
  let response: Response;
  try {
    response = await fetch(`${ENGINE}${path}`, init);
  } catch {
    throw new EditHandoffError("engine");
  }
  let body: T | null = null;
  try { body = (await response.json()) as T; } catch { body = null; }
  return { status: response.status, ok: response.ok, body };
}

/**
 * Import a presenter video into the editing engine and start a smart-edit job with the
 * editing page's defaults (stock materials, both outputs, full trim, auto music, no hook,
 * no storyboard stop). Engines without /api/uploads/from-url answer 404 → "unsupported".
 */
export async function importPresenterVideo(videoUrl: string, title: string): Promise<JobSummary> {
  const imported = await engineJson<{ upload?: string; error?: string }>("/api/uploads/from-url", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url: videoUrl }),
  });
  if (imported.status === 404) throw new EditHandoffError("unsupported");
  if (!imported.ok || !imported.body?.upload) {
    throw new EditHandoffError("failed", imported.body?.error ?? `HTTP ${imported.status}`);
  }
  const presets = await engineJson<PresetSummary[]>("/api/presets");
  const preset = presets.ok && Array.isArray(presets.body) ? pickPreset(presets.body, lastPreset()) : null;
  if (!preset) throw new EditHandoffError("preset");
  try {
    return await createJob({
      upload: imported.body.upload,
      preset,
      title,
      materials: "stock",
      output: "both",
      trim: "full",
      bgm: "auto",
      hook: "none",
      review: false,
    });
  } catch (error) {
    throw new EditHandoffError("failed", error instanceof Error ? error.message : String(error));
  }
}

/** 送去剪辑: import the video, start the edit job, and record it on the project. */
export async function sendProjectToEdit(projectId: string, videoUrl: string, title: string): Promise<JobSummary> {
  const job = await importPresenterVideo(videoUrl, title);
  await ensureFactoryLoaded();
  patchProject(projectId, { editJobId: job.id });
  return job;
}
