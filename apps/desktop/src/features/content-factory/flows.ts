// Content-factory workflows: create projects (from an idea, a sentence, a script, a style or
// an avatar), open a project's page, and hand a finished presenter video to the editor.
// Every flow first waits for the stored document: the first load replaces the in-memory
// state, so an edit made before it finished would be lost.
import { createJob, ENGINE, type JobSummary, type PresetSummary } from "../autoedit/engine";
import { DEFAULT_EDIT_CHOICES, type EditChoices } from "../autoedit/EditOptions";
import type { Inspiration } from "./cloud";
import { goToPage } from "./shared";
import {
  currentFactory,
  ensureFactoryLoaded,
  newId,
  patchProject,
  setFactoryFocus,
  upsertProject,
  type ContentProject,
  upsertScript,
  type ScriptDraft,
} from "./store";

const now = () => new Date().toISOString();
const TITLE_MAX = 24;

/** A short project title from a sentence or a script: its first line, trimmed. */
export function titleFrom(text: string): string {
  const line = text.trim().split(/\r?\n/)[0]?.trim() ?? "";
  return line.length > TITLE_MAX ? `${line.slice(0, TITLE_MAX)}…` : line;
}

/** Create (and save) an empty script draft. */
export async function createScriptDraft(init: Partial<Omit<ScriptDraft, "id" | "updatedAt">> = {}): Promise<ScriptDraft> {
  await ensureFactoryLoaded();
  const draft: ScriptDraft = { title: "", body: "", ...init, id: newId("script"), updatedAt: now() };
  upsertScript(draft);
  return draft;
}

/** Show a project's page; Back returns to `from` (the idea list) or the project list. */
export function openProject(projectId: string, from?: "inspiration"): void {
  setFactoryFocus({ projectId, ...(from ? { from } : {}) });
  goToPage("projects");
}

/** Create a project with its script draft. Returns the project id. */
export async function createProject(init: {
  inspirationId?: string;
  inspirationTitle?: string;
  topic?: string;
  body?: string;
  styleName?: string;
  avatarId?: string;
} = {}): Promise<string> {
  await ensureFactoryLoaded();
  const topic = init.topic?.trim() || undefined;
  const body = init.body?.trim() ?? "";
  const title = init.inspirationTitle?.trim() || titleFrom(topic ?? body);
  const id = newId("project");
  const draft = await createScriptDraft({
    title,
    body,
    inspirationId: init.inspirationId,
    inspirationTitle: init.inspirationTitle,
    styleName: init.styleName,
    projectId: id,
  });
  const at = now();
  upsertProject({
    id,
    title,
    createdAt: at,
    updatedAt: at,
    inspirationId: init.inspirationId,
    inspirationTitle: init.inspirationTitle,
    topic,
    avatarId: init.avatarId,
    scriptId: draft.id,
  });
  return id;
}

/** The project of an idea (one idea, one project): the existing one, else a new one. */
export async function projectForInspiration(item: Pick<Inspiration, "id" | "title">): Promise<string> {
  await ensureFactoryLoaded();
  const existing = currentFactory().projects.find((project) => project.inspirationId === item.id);
  if (existing) return existing.id;
  return createProject({ inspirationId: item.id, inspirationTitle: item.title ?? "" });
}

/** Clicking an idea card: open its project, creating it on first use. */
export async function openInspiration(item: Pick<Inspiration, "id" | "title">): Promise<string> {
  const id = await projectForInspiration(item);
  openProject(id, "inspiration");
  return id;
}

/** 用它写文案 on a writing style: a new project whose script uses that style. */
export async function startProjectWithStyle(styleName: string): Promise<string> {
  const id = await createProject({ styleName });
  openProject(id);
  return id;
}

/** 做口播 on an avatar: a new project that will speak with that avatar. */
export async function startProjectWithAvatar(avatarId: string): Promise<string> {
  const id = await createProject({ avatarId });
  openProject(id);
  return id;
}

/** Record a submitted presenter job on its project (a new job replaces the old one). */
export async function recordPresenterJob(projectId: string, jobId: string, editChoices?: EditChoices): Promise<void> {
  await ensureFactoryLoaded();
  patchProject(projectId, {
    presenterJobId: jobId,
    editChoices,
    editHandoffError: undefined,
    presenterStatus: "queued",
    presenterVideo: undefined,
    presenterCover: undefined,
    editJobId: undefined,
    editStatus: undefined,
    editVideo: undefined,
    editThumb: undefined,
    updatedAt: now(),
  });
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
 * Import a presenter video into the editing engine and start a smart-edit job with the given
 * options (else the editing page's defaults), never stopping at the storyboard. Engines
 * without /api/uploads/from-url answer 404 → "unsupported".
 */
export async function importPresenterVideo(videoUrl: string, title: string, choices?: Partial<EditChoices>): Promise<JobSummary> {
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
  const preset = presets.ok && Array.isArray(presets.body) ? pickPreset(presets.body, choices?.preset ?? lastPreset()) : null;
  if (!preset) throw new EditHandoffError("preset");
  const options = { ...DEFAULT_EDIT_CHOICES, output: "both" as const, ...choices };
  try {
    return await createJob({
      upload: imported.body.upload,
      preset,
      title,
      materials: options.materials,
      ...(options.materials === "mine" && options.materialsFolder ? { materialsFolder: options.materialsFolder } : {}),
      output: options.output,
      trim: options.trim,
      bgm: options.bgm,
      hook: options.hook,
      review: false,
    });
  } catch (error) {
    throw new EditHandoffError("failed", error instanceof Error ? error.message : String(error));
  }
}

/** 送去剪辑: import the video, start the edit job, and record it on the project. */
export async function sendProjectToEdit(projectId: string, videoUrl: string, title: string, choices?: Partial<EditChoices>): Promise<JobSummary> {
  const job = await importPresenterVideo(videoUrl, title, choices);
  await ensureFactoryLoaded();
  patchProject(projectId, {
    editJobId: job.id,
    editStatus: job.status,
    editVideo: undefined,
    editThumb: undefined,
    editHandoffError: undefined,
    updatedAt: now(),
  });
  return job;
}

// Presenter jobs already handed to smart edit in this run of the app (renders and pages repeat).
const autoHandedOff = new Set<string>();

/**
 * After 生成成片: the presenter video is ready, so start smart edit with the options chosen then.
 * Once per presenter job; a failure is kept on the project and 送去剪辑 stays as the fallback.
 */
export async function autoSendToEdit(project: ContentProject, videoUrl: string): Promise<void> {
  const key = project.presenterJobId;
  if (!key || !project.editChoices || project.editJobId || project.editHandoffError || autoHandedOff.has(key)) return;
  autoHandedOff.add(key);
  try {
    await sendProjectToEdit(project.id, videoUrl, project.title || project.id, project.editChoices);
  } catch (error) {
    const kind = error instanceof EditHandoffError ? error.kind : "failed";
    const message = error instanceof Error ? error.message : String(error);
    patchProject(project.id, { editHandoffError: kind === "failed" ? message || kind : kind });
  }
}

/** Test hook: forget which presenter jobs were handed off. */
export function resetAutoHandoffForTests() {
  autoHandedOff.clear();
}
