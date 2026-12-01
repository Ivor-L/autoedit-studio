import { useEffect, useSyncExternalStore } from "react";
import { currentFactory, ensureFactoryLoaded, patchProject } from "./store";
import { legacyProfilePatch, type IterationProject } from "./iterationProject";
import { api } from "../../lib/api";
import { profiles, PROFILE_LIMIT, type CreatorProfile, type CreatorProfileInput, type ProfileMemoryAction, type ProfileMemory, type ProfileEnhancementJob } from "./profiles";
import { assertProfileScope, invalidateProfileScope, profileScope, setProfileScope, subscribeProfileScope } from "./profileScope";
import { checkedGenerationJob, requestProfileGeneration } from "./profileGeneration";
interface State { profiles: CreatorProfile[]; defaultProfileId: string | null; activeId: string | null; accountId: string | null; ready: boolean; error: unknown }
let state: State = { profiles: [], defaultProfileId: null, activeId: null, accountId: null, ready: false, error: null };
const observedJobs = new Map<string, ProfileEnhancementJob>();
export const profileGenerationJob = (id: string) => observedJobs.get(id);
const listeners = new Set<() => void>();
let creating = 0;
let generation = 0, loading: Promise<void> | null = null;
const emit = (next: State) => { state = next; for (const listener of listeners) listener(); };
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
const key = (account: string) => `nexcut.activeProfile.${encodeURIComponent(account)}`;
function saved(account: string): string | null { try { return localStorage.getItem(key(account)); } catch { return null; } }
function remember(account: string, id: string) { try { localStorage.setItem(key(account), id); } catch { /* Current session remains usable. */ } }
export function loadProfiles(force = false): Promise<void> {
  if (loading && !force) return loading;
  const at = ++generation;
  const task = (async () => {
    try {
      const owner = await api.nexcutAccountStatus();
      if (at !== generation) return;
      const accountId = owner.loggedIn ? owner.user?.id ?? null : null;
      if (!accountId) { setProfileScope(null, null, null); emit({ profiles: [], defaultProfileId: null, activeId: null, accountId: null, ready: true, error: null }); return; }
      if (state.accountId !== accountId) emit({ profiles: [], defaultProfileId: null, activeId: null, accountId, ready: false, error: null });
      const result = await profiles.list();
      await ensureFactoryLoaded();
      const check = await api.nexcutAccountStatus();
      if (at !== generation || !check.loggedIn || check.user?.id !== accountId) return;
      const wanted = saved(accountId), activeId = result.profiles.some(p => p.id === wanted) ? wanted : result.defaultProfileId;
      setProfileScope(accountId, activeId, result.defaultProfileId);
      // One-time additive migration: never move already-owned data to another account.
      for (const project of currentFactory().projects as IterationProject[]) {
        if (project.profileId && !result.profiles.some(p => p.id === project.profileId)) continue;
        const patch = legacyProfilePatch(project, accountId, result.defaultProfileId);
        if (patch) patchProject(project.id, patch);
      }
      emit({ ...result, accountId, activeId, ready: true, error: null });
    } catch (error) { if (at === generation) emit({ ...state, ready: true, error }); }
  })();
  loading = task; void task.finally(() => { if (loading === task) loading = null; });
  return task;
}
if (typeof window !== "undefined") window.addEventListener("nexcut-account-changed", () => {
  ++generation; loading = null; observedJobs.clear();
  emit({ profiles: [], defaultProfileId: null, activeId: null, accountId: null, ready: false, error: null });
  void loadProfiles(true);
});
export function switchProfile(id: string): void {
  if (!state.accountId || !state.profiles.some(p => p.id === id)) return;
  remember(state.accountId, id); setProfileScope(state.accountId, id, state.defaultProfileId);
  emit({ ...state, activeId: id });
}
async function ownerGuard(scope: ReturnType<typeof profileScope>) {
  assertProfileScope(scope);
  const value = await api.nexcutAccountStatus(); assertProfileScope(scope);
  if (!scope.accountId || !value.loggedIn || value.user?.id !== scope.accountId) throw new DOMException("Account changed", "AbortError");
}
export async function saveProfile(input: CreatorProfileInput, existing?: CreatorProfile): Promise<CreatorProfile> {
  const scope = profileScope(); await ownerGuard(scope);
  if (!existing && state.profiles.length + creating >= PROFILE_LIMIT) throw new Error("Maximum 5 profiles / 最多 5 个画像");
  if (!existing) creating++;
  try {
    const result = existing ? await profiles.update(existing.id, input, existing.revision) : await profiles.create(input);
    await ownerGuard(scope);
    emit({ ...state, profiles: [...state.profiles.filter(p => p.id !== result.id), result] });
    if (!existing) {
      try { await generateProfile(result.id, "resume"); }
      catch (error) {
        await ownerGuard(scope);
        const updated = { ...result, generation: { status: "uncertain" as const, error: error instanceof Error ? error.message : String(error) } };
        emit({ ...state, profiles: state.profiles.map(p => p.id === result.id ? updated : p) });
      }
      switchProfile(result.id);
    }
    return state.profiles.find(p => p.id === result.id) ?? result;
  } finally { if (!existing) creating--; }
}
/** Memory has its own explicit confirmation boundary; generic Save never applies drafts. */
export async function applyProfileMemory(profileId: string, action: ProfileMemoryAction): Promise<{ profile: CreatorProfile; memory: ProfileMemory }> {
  const scope = profileScope(); await ownerGuard(scope);
  const value = await profiles.memoryAction(profileId, action); await ownerGuard(scope);
  // Memory changes advance the server profile revision. Re-read before the next PATCH.
  const result = await profiles.list(); await ownerGuard(scope);
  const profile = result.profiles.find(p => p.id === profileId);
  if (!profile) throw new Error("Profile no longer exists");
  emit({ ...state, profiles: result.profiles, defaultProfileId: result.defaultProfileId });
  return { profile, memory: value.memory };
}
export async function deleteProfile(id: string): Promise<void> {
  const scope = profileScope(); await ownerGuard(scope);
  if (id === state.defaultProfileId) throw new Error("Default profile cannot be deleted / 不能删除默认画像");
  await profiles.remove(id); await ownerGuard(scope);
  emit({ ...state, profiles: state.profiles.filter(p => p.id !== id) });
  if (state.activeId === id && state.defaultProfileId) switchProfile(state.defaultProfileId);
}
export function useProfiles() {
  const value = useSyncExternalStore(subscribe, () => state, () => state);
  useEffect(() => { if (!state.ready) void loadProfiles(); }, []);
  return { ...value, active: value.profiles.find(p => p.id === value.activeId) ?? null };
}
export function useProfileScope() { return useSyncExternalStore(subscribeProfileScope, profileScope, profileScope); }
/** Test-only reset; never changes the local content document. */
export function resetProfilesForTests() { generation++; loading = null; observedJobs.clear(); invalidateProfileScope(); emit({ profiles: [], defaultProfileId: null, activeId: null, accountId: null, ready: false, error: null }); }

export const activeCreatorProfile = () => state.profiles.find(p => p.id === state.activeId) ?? null;


const generationRequests = new Map<string, Promise<void>>();
export function generateProfile(id: string, mode: "resume" | "regenerate" = "resume", options: { timeoutMs?: number } = {}): Promise<void> {
  const scope = profileScope(), key = JSON.stringify([scope.accountId, id]);
  const pending = generationRequests.get(key); if (pending) return pending;
  const task = (async () => {
    await ownerGuard(scope);
    const profile = state.profiles.find(p => p.id === id); if (!profile) throw new Error("Profile missing");
    try {
      const result = await requestProfileGeneration(profile, mode, options); await ownerGuard(scope);
      if (result.job) observedJobs.set(id, result.job);
      const latest = state.profiles.find(p => p.id === id); if (!latest) return;
      emit({ ...state, profiles: state.profiles.map(p => p.id === id ? { ...p, generation: result.generation } : p) });
    } catch (error) {
      await ownerGuard(scope);
      emit({ ...state, profiles: state.profiles.map(p => p.id === id ? { ...p, generation: { status: "uncertain", error: error instanceof Error ? error.message : String(error) } } : p) });
      throw error;
    }
  })();
  generationRequests.set(key, task); void task.finally(() => { if (generationRequests.get(key) === task) generationRequests.delete(key); }).catch(() => {});
  return task;
}
export async function observeProfileGeneration(value: ProfileEnhancementJob): Promise<void> {
  const scope = profileScope(); await ownerGuard(scope);
  const profile = state.profiles.find(p => p.id === value.profileId); if (!profile) throw new Error("Profile missing");
  const job = checkedGenerationJob(value, profile.id);
  if (profile.generation?.jobId && profile.generation.jobId !== job.jobId) throw new Error("Generation job changed");
  observedJobs.set(profile.id, job);
  if (["completed", "failed", "credits", "cancelled"].includes(job.status)) {
    await loadProfiles(true); await ownerGuard(scope);
    const latest = state.profiles.find(p => p.id === profile.id);
    if (!latest || latest.generation?.jobId && latest.generation.jobId !== job.jobId) return;
  }
  emit({ ...state, profiles: state.profiles.map(p => p.id === profile.id ? { ...p, generation: { status: job.status, jobId: job.jobId, error: job.error } } : p) });
}
