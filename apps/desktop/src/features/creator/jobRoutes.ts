import { useSyncExternalStore } from "react";
import { creatorTargetVisible } from "../autoedit/moduleVisibility";
import type { CreatorNoticeTarget } from "@pi-desktop/shared";
import { useAppStore } from "../../stores/app-store";
import { openProject } from "../content-factory/flows";
import { setFactoryFocus } from "../content-factory/store";
import { goToPage } from "../content-factory/shared";
import { creatorNotices } from "./jobNotices";
import { profileScope } from "../content-factory/profileScope";
import { switchProfile } from "../content-factory/profileStore";
export type CreatorRouteRequest = { accountId: string; noticeId: string; target: CreatorNoticeTarget; sequence: number };
let request: CreatorRouteRequest | null = null;
let sequence = 0;
const listeners = new Set<() => void>();
const emit = () => { for (const listener of listeners) listener(); };
export const clearCreatorRoute = () => { request = null; emit(); };
export function openCreatorNoticeTarget(accountId: string, noticeId: string, target: CreatorNoticeTarget): void {
  if (!creatorTargetVisible(target)) return;
  if (profileScope().accountId && profileScope().accountId !== accountId) return;
  const notice = creatorNotices(accountId).find(item => item.id === noticeId);
  if (notice?.profileId) {
    switchProfile(notice.profileId);
    // Deleted/inaccessible profiles cannot fall through to the currently selected profile.
    if (profileScope().profileId !== notice.profileId) return;
  }
  if ((target.kind === "review" || target.kind === "profile") && target.profileId !== profileScope().profileId) return;
  request = { accountId, noticeId, target, sequence: ++sequence }; emit();
  if (target.kind === "work") openProject(target.projectId, "inspiration");
  else if (target.kind === "conversation") {
    const state = useAppStore.getState(), session = state.sessions.find(item => item.id === target.sessionId);
    if (session && session.source !== "remote" && session.source !== "pi-native" && !session.scheduledRun) {
      goToPage("chat"); void state.selectSession(target.sessionId).catch(error => console.warn("[creator] conversation unavailable", error));
    }
  }
  else if (target.kind === "edit") goToPage("edit");
  else if (target.kind === "inspiration") { setFactoryFocus({ inspirationId: target.inspirationId }); goToPage("inspiration"); }
  else if (target.kind === "calendar") { setFactoryFocus({ calendarEntryId: target.entryId }); goToPage("inspiration"); }
  else goToPage("inspiration"); // The app-owned history surface consumes the exact run below.
}
/** EditPage consumes target.kind === "edit", then setOpenJob(target.jobId). */
export function useCreatorRouteRequest(accountId: string | null) {
  return useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    () => request?.accountId === accountId ? request : null, () => null);
}
export function consumeCreatorRoute(sequence: number): void { if (request?.sequence === sequence) clearCreatorRoute(); }
