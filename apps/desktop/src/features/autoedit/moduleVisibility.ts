/** Release presentation policy; stored creator data and backend authorization stay intact. */
declare const __NEXCUT_HIDE_CREATOR_MODULES__: boolean;
export const CREATOR_MODULES_HIDDEN = typeof __NEXCUT_HIDE_CREATOR_MODULES__ !== "undefined" && __NEXCUT_HIDE_CREATOR_MODULES__;

const CREATOR_PAGES = new Set(["inspiration", "projects", "profiles"]);
export function isHiddenCreatorPage(page: string): boolean {
  return CREATOR_MODULES_HIDDEN && CREATOR_PAGES.has(page);
}
export function visibleNexcutPage<T extends string>(page: T): T | "edit" {
  return isHiddenCreatorPage(page) ? "edit" : page;
}
export function creatorTargetVisible(target: { kind: string }): boolean {
  return !CREATOR_MODULES_HIDDEN || target.kind === "edit" || target.kind === "conversation";
}
