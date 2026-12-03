// Renderer-only context. Tokens and authoritative ownership remain in Main/server.
export const PROFILE_EVENT = "nexcut-profile-changed";
export interface ProfileScope { accountId: string | null; profileId: string | null; defaultProfileId: string | null; epoch: number }
let state: ProfileScope = { accountId: null, profileId: null, defaultProfileId: null, epoch: 0 };
let managed = false;
export const profileScopeManaged = () => managed;
const listeners = new Set<() => void>();
export const profileScope = () => state;
export const profileScopeKey = () => JSON.stringify([state.accountId, state.profileId, state.epoch]);
export const subscribeProfileScope = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export function setProfileScope(accountId: string | null, profileId: string | null, defaultProfileId: string | null): void {
  if (accountId) managed = true;
  if (state.accountId === accountId && state.profileId === profileId && state.defaultProfileId === defaultProfileId) return;
  state = { accountId, profileId, defaultProfileId, epoch: state.epoch + 1 };
  for (const listener of listeners) listener();
  if (typeof window !== "undefined") window.dispatchEvent(new Event(PROFILE_EVENT));
}
export function invalidateProfileScope(): void {
  state = { accountId: null, profileId: null, defaultProfileId: null, epoch: state.epoch + 1 };
  for (const listener of listeners) listener();
  if (typeof window !== "undefined") window.dispatchEvent(new Event(PROFILE_EVENT));
}
if (typeof window !== "undefined") window.addEventListener("nexcut-account-changed", invalidateProfileScope);
export const scopeIsCurrent = (scope: ProfileScope) => scope.epoch === state.epoch && scope.accountId === state.accountId && scope.profileId === state.profileId;
export function assertProfileScope(scope: ProfileScope): void {
  if (!scopeIsCurrent(scope)) throw new DOMException("Context changed", "AbortError");
}
/** Untagged legacy data belongs ONLY to the default profile. */
export function belongsToProfile(value: { profileId?: string; accountId?: string; artifactAccountId?: string; calendarAccountId?: string }, scope = state): boolean {
  if (!scope.accountId || !scope.profileId) return false;
  const owner = value.accountId || value.artifactAccountId || value.calendarAccountId;
  return (!owner || owner === scope.accountId) && (value.profileId ? value.profileId === scope.profileId : scope.profileId === scope.defaultProfileId);
}
export function scopedCloudPath(path: string, scope = state): string {
  if (!scope.profileId || /^\/profiles(?:[/?]|$)/.test(path)) return path;
  const [pathname, query = ""] = path.split("?", 2);
  const params = new URLSearchParams(query);
  const explicit = params.get("profileId");
  if (explicit && explicit !== scope.profileId) throw new DOMException("Context changed", "AbortError");
  params.set("profileId", scope.profileId);
  return `${pathname}?${params}`;
}
