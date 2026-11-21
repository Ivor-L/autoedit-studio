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

/** The pipeline stages a project moves through; each stage records the id it produced. */
export interface ContentProject {
  id: string;
  title: string;
  createdAt: string;
  inspirationId?: string;
  inspirationTitle?: string;
  scriptId?: string;
  presenterJobId?: string;
  /** Engine job id of the smart-edit run, once the presenter video was sent to editing. */
  editJobId?: string;
}

export interface FactoryState {
  version: 1;
  scripts: ScriptDraft[];
  projects: ContentProject[];
}

/** Which item a page should open when it is navigated to from another page. */
export interface FactoryFocus {
  scriptId?: string;
  presenterScript?: string;
  presenterProjectId?: string;
  avatarId?: string;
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
  return {
    version: 1,
    scripts: scripts.filter((item): item is ScriptDraft =>
      !!item && typeof item === "object" && typeof (item as ScriptDraft).id === "string"
      && typeof (item as ScriptDraft).body === "string"),
    projects: projects.filter((item): item is ContentProject =>
      !!item && typeof item === "object" && typeof (item as ContentProject).id === "string"),
  };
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

export function patchProject(id: string, patch: Partial<ContentProject>) {
  const current = state.projects.find((item) => item.id === id);
  if (current) upsertProject({ ...current, ...patch });
}

export function deleteProject(id: string) {
  update({ ...state, projects: state.projects.filter((item) => item.id !== id) });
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
