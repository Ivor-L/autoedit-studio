import { useEffect } from "react";
import type { AccountState } from "../autoedit/engine";
import { useAppStore } from "../../stores/app-store";

/** Account status returns only after Main has synchronized provider readiness. */
export function useAccountModelCatalog(ready: boolean, account: AccountState | null): void {
  const refreshModelCatalog = useAppStore((state) => state.refreshModelCatalog);
  const accountKey = account
    ? account.loggedIn ? `signed-in:${account.user?.id ?? ""}` : "signed-out"
    : null;
  useEffect(() => {
    if (!ready || accountKey === null) return;
    let current = true;
    void (async () => {
      // Permissions can hold the first Host snapshot past its RPC timeout. Once
      // account readiness arrives, recover it without resetting navigation/drafts.
      if (!useAppStore.getState().healthOk) await useAppStore.getState().bootstrap();
      if (current) await refreshModelCatalog(() => current);
    })().catch((error: unknown) => {
      if (current) console.warn("Account model catalog refresh failed", error);
    });
    return () => { current = false; };
  }, [ready, accountKey, refreshModelCatalog]);
}
