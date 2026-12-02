import { useEffect, useRef } from "react";
import { CREATOR_MODULES_HIDDEN, creatorTargetVisible } from "../autoedit/moduleVisibility";
import i18n from "i18next";
import { api } from "../../lib/api";
import { ACCOUNT_EVENT } from "../autoedit/accountEvents";
import { ensureFactoryLoaded, factoryReady } from "../content-factory/store";
import { createCreatorJobObserver, readCreatorStatus } from "./jobObserver";
import { creatorNotices, readCreatorNotice } from "./jobNotices";
import { creatorObservationAccount, scopeCreatorJobs } from "./jobStatus";
import { clearCreatorRoute, openCreatorNoticeTarget } from "./jobRoutes";
import { noticeNativeCopy } from "./noticeText";
import { iterationNoticeDependencies, observeIteration } from "../content-factory/iterationNotices";
import { PROFILE_EVENT } from "../content-factory/profileScope";

let dismissNavigatedNotice: ((id: string) => Promise<unknown>) | null = null;
/** Mounted once by AppShell, not by a navigated page or an Agent tool. */
export function useCreatorJobObserver(ready: boolean, accountId: string | null) {
  const selectedAccount = useRef(accountId); selectedAccount.current = accountId;
  useEffect(() => {
    if (!ready || !accountId) return;
    let alive = true, epoch = 0, verified = false;
    let nativeScopeId: string | null = null;
    let observer: ReturnType<typeof createCreatorJobObserver> | null = null;
    let dispose: (() => void) | null = null;
    const current = () => alive && verified && selectedAccount.current === accountId;
    const suspend = () => {
      epoch += 1; verified = false; observer?.pause(); dispose?.(); dispose = null;
      dismissNavigatedNotice = null; scopeCreatorJobs(null); clearCreatorRoute();
      const scopeId = nativeScopeId; nativeScopeId = null;
      if (scopeId) void api.setCreatorNotificationScope({ accountId: null, scopeId }).catch(error => console.warn("[creator] native scope cleanup failed", error));
    };
    const resume = async () => {
      suspend(); const at = epoch;
      try {
        // Confirm real identity after every account event; never reuse a cached account while awaiting.
        const account = await api.nexcutAccountStatus();
        if (!alive || at !== epoch || selectedAccount.current !== accountId || !account.loggedIn || account.user?.id !== accountId) return;
        await ensureFactoryLoaded();
        if (!alive || at !== epoch || !factoryReady()) return;
        const scopeId = crypto.randomUUID();
        await api.setCreatorNotificationScope({ accountId, scopeId });
        if (!alive || at !== epoch) {
          void api.setCreatorNotificationScope({ accountId: null, scopeId }).catch(error => console.warn("[creator] stale scope cleanup failed", error));
          return;
        }
        verified = true; nativeScopeId = scopeId; scopeCreatorJobs(accountId);
        // Preserve active observations on same-account balance refresh; stale requests remain fenced.
        observer ??= createCreatorJobObserver(accountId, {
          read: readCreatorStatus, now: Date.now, discoverFactory: !CREATOR_MODULES_HIDDEN,
          notify: async notice => {
            if (current() && nativeScopeId && creatorTargetVisible(notice.target)) await api.showCreatorNotification({ ...noticeNativeCopy(notice, i18n.language), id: notice.id, accountId, scopeId: nativeScopeId, target: notice.target });
          },
          onError: (kind, error) => console.warn(`[creator] status read failed (${kind})`, error),
        });
        observer.resume();
        dismissNavigatedNotice = id => api.dismissCreatorNotification({ accountId, scopeId, id });
        const off = api.onCreatorNotificationActivated(event => {
          if (!current() || event.accountId !== accountId || event.scopeId !== scopeId) return;
          const notice = creatorNotices(accountId).find(item => item.id === event.id);
          if (notice) openCreatorNoticeTarget(accountId, notice.id, notice.target);
        });
        const timer = setInterval(observer.tick, 1000); observer.tick();
        let iterationActive: AbortController | null = null;
        const iterationTick = () => {
          if (CREATOR_MODULES_HIDDEN || !current() || iterationActive) return;
          const controller = new AbortController(); iterationActive = controller;
          const deadline = setTimeout(() => controller.abort(), 15_000);
          void observeIteration(accountId, { ...iterationNoticeDependencies, notify: async notice => {
            if (current() && nativeScopeId && creatorTargetVisible(notice.target)) await api.showCreatorNotification({ ...noticeNativeCopy(notice, i18n.language), id: notice.id, accountId, scopeId: nativeScopeId, target: notice.target });
          } }, controller.signal).catch(error => { if (current() && !controller.signal.aborted) console.warn("[creator] iteration observation failed", error); })
            .finally(() => { clearTimeout(deadline); if (iterationActive === controller) iterationActive = null; });
        };
        const profileChanged = () => { iterationActive?.abort(); iterationActive = null; iterationTick(); };
        window.addEventListener(PROFILE_EVENT, profileChanged);
        const iterationTimer = setInterval(iterationTick, 60_000); iterationTick();
        dispose = () => { clearInterval(timer); clearInterval(iterationTimer); iterationActive?.abort(); window.removeEventListener(PROFILE_EVENT, profileChanged); off(); };
      } catch (error) { if (alive && at === epoch) { scopeCreatorJobs(null); console.warn("[creator] observer unavailable", error); } }
    };
    // Suspend synchronously before any account refresh settles.
    const changed = () => { void resume(); };
    window.addEventListener(ACCOUNT_EVENT, changed); void resume();
    return () => { alive = false; suspend(); observer?.stop(); window.removeEventListener(ACCOUNT_EVENT, changed); };
  }, [ready, accountId]);
}

/** Destination components call after the exact result opens, never on a generic sidebar click. */
export async function acknowledgeCreatorNavigation(accountId: string, noticeId: string): Promise<void> {
  await readCreatorNotice(accountId, noticeId, () => creatorObservationAccount() === accountId);
  if (creatorObservationAccount() === accountId) await dismissNavigatedNotice?.(noticeId);
}
