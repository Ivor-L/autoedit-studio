// The two NexCut hubs shown as single sidebar entries, each with capsule tabs inside.
import { createContext, useContext, type ReactNode } from "react";

export type HubId = "factory" | "assets" | "profiles";

export const HUB_PAGES = {
  // Projects live on the idea page (above the ideas); "projects" is only the route of one project.
  factory: ["inspiration"],
  assets: ["avatars", "styles", "presets", "materials"],
  profiles: ["profiles"],
} as const;

export type HubPage = (typeof HUB_PAGES)[HubId][number];

export function hubOf(page: string): HubId | null {
  if (page === "projects") return "factory"; // Detail belongs to the hub, not its tab list.
  for (const hub of Object.keys(HUB_PAGES) as HubId[]) {
    if ((HUB_PAGES[hub] as readonly string[]).includes(page)) return hub;
  }
  return null;
}

const LAST_KEY = "nexcut.hub.last.";

function storage(): Storage | null {
  try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; }
}

/** The tab a hub opens on: the one used last, else its first tab. */
export function lastHubPage(hub: HubId): HubPage {
  const saved = storage()?.getItem(LAST_KEY + hub) ?? "";
  return (HUB_PAGES[hub] as readonly string[]).includes(saved) ? (saved as HubPage) : HUB_PAGES[hub][0];
}

export function rememberHubPage(page: string): void {
  const hub = hubOf(page);
  if (hub) storage()?.setItem(LAST_KEY + hub, page === "projects" ? "inspiration" : page);
}

/**
 * Inside a hub this carries the capsule tab row. Page headers render it where their title would be,
 * so the tabs and the page's own actions (e.g. "New idea") share one row.
 */
export const HubContext = createContext<ReactNode | null>(null);

export function useHubTabs(): ReactNode | null {
  return useContext(HubContext);
}

export function useInHub(): boolean {
  return useContext(HubContext) !== null;
}
