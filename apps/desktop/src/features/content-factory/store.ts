// Local content-factory state: script drafts and content projects (one project follows a
// piece of content from idea to finished video). Persisted by Main as one JSON document.
import { useSyncExternalStore } from "react";
import type { NexcutFactoryDocument } from "@pi-desktop/shared";
import { api } from "../../lib/api";

export interface ScriptDraft {
  id: string;
  title: string;
  body: string;
  inspirationId?: string;
  inspirationTitle?: string;
  styleName?: string;
  projectId?: string;
  updatedAt: string;
}

/**
 * One piece of content, run start to finish on its project page: idea → script → presenter → edit.
 * An idea has at most one project; a project may also start from a sentence or a pasted script.
 */
export interface ContentProject {
  id: string;
  title: string;
  createdAt: string;
  updatedAt?: string;
  inspirationId?: string;
  inspirationTitle?: string;
  /** The one-sentence idea of a project started without an idea; the script is expanded from it. */
  topic?: string;
  scriptId?: string;
  /** Avatar preselected for the presenter step (e.g. started from an avatar card). */
  avatarId?: string;
  presenterJobId?: string;
  /** Engine job id of the smart-edit run, once the presenter video was sent to editing. */
  editJobId?: string;
  /** Last seen job states and media, so the project list renders without asking every job again. */
  presenterStatus?: string;
  presenterVideo?: string;
  presenterCover?: string;
  editStatus?: string;
  editVideo?: string;
  editThumb?: string;
}

export interface FactoryState {
  version: 1;
  scripts: ScriptDraft[];
  projects: ContentProject[];
}

/** Which project the projects page should open when it is navigated to from another page. */
export interface FactoryFocus {
  /** Open this project's page. */
  projectId?: string;
  /** Where Back returns to from that project (default: the project list). */
  from?: "inspiration";
}

const EMPTY: FactoryState = { version: 1, scripts: [], projects: [] };

let state: FactoryState = EMPTY;
let focus: FactoryFocus = {};
let status: { ready: boolean; error: string | null } = { ready: false, error: null };
let snapshot = { state, focus, status };
let loading: Promise<void> | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function emit() {
  snapshot = { state, focus, status };
  for (const listener of listeners) listener();
}

/** Accept a stored document, dropping malformed entries instead of failing the whole page. */
export function normalizeFactory(value: NexcutFactoryDocument | null | undefined): FactoryState {
  if (!value || value.version !== 1) return EMPTY;
  const scripts = Array.isArray(value.scripts) ? value.scripts : [];
  const projects = Array.isArray(value.projects) ? value.projects : [];
  return adoptLooseScripts({
    version: 1,
    scripts: scripts.filter((item): item is ScriptDraft =>
      !!item && typeof item === "object" && typeof (item as ScriptDraft).id === "string"
      && typeof (item as ScriptDraft).body === "string"),
    projects: projects.filter((item): item is ContentProject =>
      !!item && typeof item === "object" && typeof (item as ContentProject).id === "string"),
  });
}

/**
 * Scripts written before projects owned every script (the old 文案 page) become projects of
 * their own, so nothing disappears now that scripts live only inside projects. The id derives
 * from the script, so loading twice adopts nothing twice.
 */
export function adoptLooseScripts(value: FactoryState): FactoryState {
  const owned = new Set(value.projects.map((item) => item.scriptId).filter(Boolean));
  const projectIds = new Set(value.projects.map((item) => item.id));
  const adopted: ContentProject[] = [];
  const scripts = value.scripts.map((script) => {
    if (owned.has(script.id)) return script;
    const linked = script.projectId && projectIds.has(script.projectId) ? value.projects.find((item) => item.id === script.projectId) : undefined;
    if (linked && !linked.scriptId) {
      adopted.push({ ...linked, scriptId: script.id });
      return script;
    }
    const id = `project-of-${script.id}`;
    if (!projectIds.has(id)) {
      adopted.push({
        id,
        title: script.title,
        createdAt: script.updatedAt,
        updatedAt: script.updatedAt,
        inspirationId: script.inspirationId,
        inspirationTitle: script.inspirationTitle,
        scriptId: script.id,
      });
    }
    return { ...script, projectId: id };
  });
  if (!adopted.length) return value;
  const replaced = new Map(adopted.map((item) => [item.id, item]));
  const projects = value.projects.map((item) => replaced.get(item.id) ?? item);
  const fresh = adopted.filter((item) => !projectIds.has(item.id));
  return { version: 1, scripts, projects: [...fresh, ...projects] };
}

/** Items edited before the first load finished win over their stored copies. */
export function mergeFactory(stored: FactoryState, local: FactoryState): FactoryState {
  const merge = <T extends { id: string }>(saved: T[], edited: T[]) => {
    const ids = new Set(edited.map((item) => item.id));
    return [...edited, ...saved.filter((item) => !ids.has(item.id))];
  };
  return { version: 1, scripts: merge(stored.scripts, local.scripts), projects: merge(stored.projects, local.projects) };
}

let editedBeforeLoad = false;

export function ensureFactoryLoaded(): Promise<void> {
  if (!loading) {
    loading = api.loadNexcutFactory()
      .then((value) => {
        const stored = normalizeFactory(value);
        state = editedBeforeLoad ? mergeFactory(stored, state) : stored;
        status = { ready: true, error: null };
        if (editedBeforeLoad) { editedBeforeLoad = false; scheduleSave(); }
      })
      .catch((error: unknown) => {
        // A damaged file stays on disk; edits are blocked rather than overwriting it.
        status = { ready: false, error: error instanceof Error ? error.message : String(error) };
      })
      .finally(emit);
  }
  return loading;
}

function scheduleSave() {
  if (!status.ready) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    void api.saveNexcutFactory(state as unknown as NexcutFactoryDocument).catch((error: unknown) => {
      status = { ...status, error: error instanceof Error ? error.message : String(error) };
      emit();
    });
  }, 400);
}

function update(next: FactoryState) {
  state = next;
  // Before the document is loaded, keep the edit in memory; loading merges it in.
  if (!status.ready) { editedBeforeLoad = true; void ensureFactoryLoaded(); }
  emit();
  scheduleSave();
}

/** The current document (for flows; components use useFactory). */
export function currentFactory(): FactoryState {
  return state;
}

export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function upsertScript(script: ScriptDraft) {
  const rest = state.scripts.filter((item) => item.id !== script.id);
  update({ ...state, scripts: [{ ...script, updatedAt: new Date().toISOString() }, ...rest] });
}

export function deleteScript(id: string) {
  update({ ...state, scripts: state.scripts.filter((item) => item.id !== id) });
}

export function upsertProject(project: ContentProject) {
  const rest = state.projects.filter((item) => item.id !== project.id);
  update({ ...state, projects: [project, ...rest] });
}

/** Change a project in place (it keeps its position); a patch that changes nothing is not saved. */
export function patchProject(id: string, patch: Partial<ContentProject>) {
  const current = state.projects.find((item) => item.id === id);
  if (!current) return;
  const keys = Object.keys(patch) as (keyof ContentProject)[];
  if (keys.every((key) => current[key] === patch[key])) return;
  update({ ...state, projects: state.projects.map((item) => (item.id === id ? { ...item, ...patch } : item)) });
}

/** Delete a project together with its script. */
export function deleteProject(id: string) {
  const project = state.projects.find((item) => item.id === id);
  update({
    ...state,
    projects: state.projects.filter((item) => item.id !== id),
    scripts: state.scripts.filter((item) => item.id !== project?.scriptId && item.projectId !== id),
  });
}

export function setFactoryFocus(next: FactoryFocus) {
  focus = next;
  emit();
}

/** Read and clear the focus a page was opened with. */
export function takeFactoryFocus(): FactoryFocus {
  const current = focus;
  focus = {};
  snapshot = { state, focus, status };
  return current;
}

export function useFactory() {
  return useSyncExternalStore(
    (listener) => { listeners.add(listener); void ensureFactoryLoaded(); return () => listeners.delete(listener); },
    () => snapshot,
    () => snapshot,
  );
}

/** Test hook: reset module state between cases. */
export function resetFactoryForTests(next: FactoryState = EMPTY) {
  state = next;
  editedBeforeLoad = false;
  focus = {};
  status = { ready: true, error: null };
  loading = Promise.resolve();
  emit();
}
