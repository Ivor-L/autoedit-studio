// Content-factory workflows: create projects (from an idea, a sentence, a script, a style or
// an avatar), open a project's page, and hand a finished presenter video to the editor.
// Every flow first waits for the stored document: the first load replaces the in-memory
// state, so an edit made before it finished would be lost.
import { createJob, ENGINE, type JobSummary, type PresetSummary } from "../autoedit/engine";
import { engineFetch } from "../autoedit/engine-client";
import { DEFAULT_EDIT_CHOICES, editRequest, type EditChoices } from "../autoedit/EditOptions";
import { cloud, CloudError, type Inspiration } from "./cloud";
import { activeCreatorProfile } from "./profileStore";
import { api } from "../../lib/api";
import { confirmStyleFinal } from "./styleFinal";
import { profileScope, assertProfileScope, belongsToProfile, scopeIsCurrent } from "./profileScope";
import { topicFromIdea } from "./iterationTopic";
import { classifyIterationInput } from "./iterationInput";
import { topicFromBreakdown, usableBreakdown, type TopicOrigin, type TopicReference } from "./breakdown";
import type { IterationProject, IterationProjectFields, IterationIdea } from "./iterationProject";
import { inspirationSource } from "./contentModel";
import { forgetIdeaMedia } from "./ideaMedia";
import type { TopicBrief } from "./discovery";
import { snapshotTopicBrief } from "./topicBrief";
import { goToPage } from "./shared";
import {
  currentFactory,
  deleteProject,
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
export async function createScriptDraft(init: Partial<Omit<ScriptDraft, "id" | "updatedAt">> = {}, signal?: AbortSignal): Promise<ScriptDraft> {
  const scope = profileScope();
  await ensureFactoryLoaded();
  assertProfileScope(scope);
  signal?.throwIfAborted();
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
  topicBrief?: TopicBrief;
  origin?: TopicOrigin;
  reference?: TopicReference;
} = {}, signal?: AbortSignal): Promise<string> {
  const scope = profileScope();
  await ensureFactoryLoaded();
  assertProfileScope(scope);
  if (scope.accountId) {
    const owner = await api.nexcutAccountStatus(); assertProfileScope(scope);
    if (!owner.loggedIn || owner.user?.id !== scope.accountId) throw new DOMException("Account changed", "AbortError");
  }
  signal?.throwIfAborted();
  const profile = activeCreatorProfile();
  const brief = init.topicBrief ? snapshotTopicBrief(init.topicBrief) : undefined;
  const topic = brief?.title || init.topic?.trim() || undefined;
  const body = init.body?.trim() ?? "";
  const title = brief?.title || init.inspirationTitle?.trim() || titleFrom(topic ?? body);
  const id = newId("project");
  const draft = await createScriptDraft({
    title,
    body,
    inspirationId: init.inspirationId,
    inspirationTitle: init.inspirationTitle,
    styleName: init.styleName ?? profile?.styleId ?? undefined,
    projectId: id,
  }, signal);
  signal?.throwIfAborted();
  assertProfileScope(scope);
  const at = now();
  upsertProject({
    id,
    title,
    createdAt: at,
    updatedAt: at,
    ...({ accountId: scope.accountId ?? undefined, profileId: scope.profileId ?? undefined, origin: init.origin, reference: init.reference } satisfies IterationProjectFields),
    inspirationId: init.inspirationId,
    inspirationTitle: init.inspirationTitle,
    topic,
    ...(brief ? { ...(!init.origin || init.origin.kind === "recommendation" ? { recommendationId: brief.recommendationId } : {}), topicBrief: brief, ...(brief.series ? { series: brief.series } : {}) } : {}),
    ...(profile?.defaults.editChoices ? { editChoices: { ...profile.defaults.editChoices, preset: profile.defaults.presetId || profile.defaults.editChoices.preset } } : {}),
    avatarId: init.avatarId ?? profile?.defaults.avatarId,
    scriptId: draft.id,
  });
  return id;
}

const pendingIdeaProjects = new Map<string, Promise<string>>();

/** One idea owns one project, including concurrent clicks before creation finishes. */
export async function projectForInspiration(item: Inspiration): Promise<string> {
  // A foreign title is never a topic; callers must choose a ready breakdown topic.
  if (item.asTemplate || inspirationSource(item) !== "manual") throw new Error("Choose a breakdown topic first");
  const scope = profileScope();
  if (scope.profileId && !belongsToProfile(item, scope)) throw new Error("Profile context changed");
  await ensureFactoryLoaded(); assertProfileScope(scope);
  const existing = (currentFactory().projects as IterationProject[]).find(project => (!scope.profileId || belongsToProfile(project, scope))
    && (project.inspirationId === item.id || (item.origin && project.origin?.kind === item.origin.kind && project.origin.id === item.origin.id)));
  if (existing) return existing.id;
  const key = `${scope.accountId}:${scope.profileId}:${item.id}`;
  const pending = pendingIdeaProjects.get(key); if (pending) return pending;
  const structured = item as Inspiration & IterationIdea;
  const own = classifyIterationInput(item.body || item.title);
  const creating = createProject({ inspirationId: item.id, inspirationTitle: item.title || "",
    ...(structured.topicBrief ? { topicBrief: structured.topicBrief, origin: structured.origin, reference: structured.reference } : {
      topicBrief: topicFromIdea(own.text, item.id, activeCreatorProfile(), own.kind === "script"),
      body: own.kind === "script" ? own.text : undefined, origin: { kind: "idea", id: item.id } }) });
  pendingIdeaProjects.set(key, creating);
  try { return await creating; }
  finally { if (pendingIdeaProjects.get(key) === creating) pendingIdeaProjects.delete(key); }
}

/** A deliberate manual-topic card click opens its Work, creating it once without writing. */
export async function openInspiration(item: Inspiration): Promise<string> {
  const id = await projectForInspiration(item);
  openProject(id, "inspiration");
  return id;
}

const pendingRecommendations = new Map<string, Promise<string>>();

/** Deduplicate by recommendation, never by its underlying source id. */
export async function projectForRecommendation(input: TopicBrief): Promise<string> {
  const scope = profileScope(), brief = snapshotTopicBrief(input);
  await ensureFactoryLoaded(); assertProfileScope(scope);
  const existing = (currentFactory().projects as IterationProject[]).find(project => project.recommendationId === brief.recommendationId && (!scope.profileId || belongsToProfile(project, scope)));
  if (existing) return existing.id;
  const key = `${scope.accountId}:${scope.profileId}:${brief.recommendationId}`;
  const pending = pendingRecommendations.get(key); if (pending) return pending;
  const creating = (async () => {
    let reference: TopicReference | undefined;
    for (const source of brief.sources.slice(0, 8)) {
      const item = await cloud.getInspiration(source.id).catch(() => null);
      assertProfileScope(scope);
      if (item && usableBreakdown(item)) { reference = { inspirationId: item.id, mode: "structure" }; break; }
    }
    return createProject({ topicBrief: brief, styleName: brief.styleName, origin: { kind: "recommendation", id: brief.recommendationId }, reference });
  })();
  pendingRecommendations.set(key, creating);
  try { return await creating; }
  finally { if (pendingRecommendations.get(key) === creating) pendingRecommendations.delete(key); }
}

const pendingBreakdowns = new Map<string, Promise<string>>();
export async function projectForBreakdown(item: Inspiration, topicIndex: number, mode: TopicReference["mode"] = "structure"): Promise<string> {
  const scope = profileScope(), fields = topicFromBreakdown(item, topicIndex, mode);
  await ensureFactoryLoaded(); assertProfileScope(scope);
  const existing = (currentFactory().projects as IterationProject[]).find(p => belongsToProfile(p, scope) && p.origin?.kind === "breakdown" && p.origin.id === fields.origin.id);
  if (existing) return existing.id;
  const key = `${scope.accountId}:${scope.profileId}:${fields.origin.id}`;
  const pending = pendingBreakdowns.get(key); if (pending) return pending;
  const creating = createProject({ ...fields, inspirationId: item.id, inspirationTitle: item.title });
  pendingBreakdowns.set(key, creating);
  try { return await creating; } finally { if (pendingBreakdowns.get(key) === creating) pendingBreakdowns.delete(key); }
}

/** Parent M0 hook: consume once on the workspace's script stage, never from rendering. */
const deliberateStarts = new Set<string>();
export function requestTopicStart(projectId: string): void { deliberateStarts.add(projectId); }
export function takeTopicStart(projectId: string): boolean { return deliberateStarts.delete(projectId); }
export function openTopicProject(projectId: string): void {
  const project = currentFactory().projects.find(p => p.id === projectId);
  const script = currentFactory().scripts.find(s => s.id === project?.scriptId);
  if (project && !project.writeRequest && !script?.body.trim()) requestTopicStart(projectId);
  openProject(projectId, "inspiration");
}
export async function setTopicProjectState(id: string, fields: Pick<IterationProjectFields, "manualStatus" | "archived">): Promise<void> {
  const scope = profileScope(); await ensureFactoryLoaded(); assertProfileScope(scope);
  const account = await api.nexcutAccountStatus(); assertProfileScope(scope);
  if (!account.loggedIn || account.user?.id !== scope.accountId) throw new DOMException("Account changed", "AbortError");
  const project = (currentFactory().projects as IterationProject[]).find(p => p.id === id && belongsToProfile(p, scope));
  if (!project) throw new Error("Project is not in the active profile");
  if (scopeIsCurrent(scope)) {
    const at = now();
    const completion = Object.prototype.hasOwnProperty.call(fields, "manualStatus")
      ? { completedAt: fields.manualStatus === "done" || ["done", "completed"].includes(project.editStatus || "") ? project.completedAt ?? at : undefined } : {};
    patchProject(id, { ...fields, ...completion, updatedAt: at });
  }
}

/** Manual sources and their project are one entry. Radar sources stay in their library. */
export async function deleteContentProject(project: ContentProject, source?: Inspiration): Promise<void> {
  const scope = profileScope();
  const original = source ?? (project.inspirationId ? (await cloud.listInspirations()).find((item) => item.id === project.inspirationId) : undefined);
  if (original && inspirationSource(original) !== "radar") {
    try { await cloud.deleteInspiration(original.id); }
    catch (error) { if (!(error instanceof CloudError && error.kind === "missing")) throw error; }
    forgetIdeaMedia(original.id);
  }
  assertProfileScope(scope);
  deleteProject(project.id);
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
  const project = currentFactory().projects.find(item => item.id === projectId);
  const account = project?.accountId || project?.artifactAccountId || project?.calendarAccountId || profileScope().accountId;
  if (account) confirmStyleFinal(projectId, "presenter", jobId, account);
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
    response = await engineFetch(`${ENGINE}${path}`, init);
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
export async function importPresenterVideo(videoUrl: string, title: string, choices?: Partial<EditChoices>, current: () => boolean = () => true): Promise<JobSummary> {
  if (!current()) throw new EditHandoffError("failed", "Editing confirmation expired");
  const imported = await engineJson<{ upload?: string; error?: string }>("/api/uploads/from-url", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url: videoUrl }),
  });
  if (!current()) throw new EditHandoffError("failed", "Editing confirmation expired");
  if (imported.status === 404) throw new EditHandoffError("unsupported");
  if (!imported.ok || !imported.body?.upload) {
    throw new EditHandoffError("failed", imported.body?.error ?? `HTTP ${imported.status}`);
  }
  const presets = await engineJson<PresetSummary[]>("/api/presets");
  const preset = presets.ok && Array.isArray(presets.body) ? pickPreset(presets.body, choices?.preset ?? lastPreset()) : null;
  if (!preset) throw new EditHandoffError("preset");
  if (!current()) throw new EditHandoffError("failed", "Editing confirmation expired");
  const options = { ...DEFAULT_EDIT_CHOICES, ...choices, preset };
  try {
    return await createJob({
      upload: imported.body.upload,
      title,
      ...editRequest(options),
    });
  } catch (error) {
    throw new EditHandoffError("failed", error instanceof Error ? error.message : String(error));
  }
}

/** 送去剪辑: import the video, start the edit job, and record it on the project. */
export async function sendProjectToEdit(projectId: string, videoUrl: string, title: string, choices?: Partial<EditChoices>, current: () => boolean = () => true): Promise<JobSummary> {
  const job = await importPresenterVideo(videoUrl, title, choices, current);
  await ensureFactoryLoaded();
  if (!current()) throw new EditHandoffError("failed", "Editing confirmation expired");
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
