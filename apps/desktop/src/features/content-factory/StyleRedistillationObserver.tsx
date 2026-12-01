import { useEffect, useState } from "react";
import { ACCOUNT_EVENT } from "../autoedit/AutoeditAccount";
import { styleNeedsRedistillation } from "@pi-desktop/shared";
import { api } from "../../lib/api";
import { subscribeStyleLearning } from "../../lib/style-learning-events";
import { collectStyleEditAnalyses } from "./styleEditAnalysis";
import { useAppStore } from "../../stores/app-store";
import { collectStyleRedistillation, startStyleRedistillation } from "./styleRedistillation";

/** One sequential idle job. The persisted admission survives navigation/restart without replay. */
export function StyleRedistillationObserver({ accountId }: { accountId: string | null }) {
  const [accountEpoch, setAccountEpoch] = useState(0);
  useEffect(() => {
    if (!accountId) return;
    let alive = true, pending = false, again = false;
    const suspend = () => { alive = false; setAccountEpoch(value => value + 1); };
    window.addEventListener(ACCOUNT_EVENT, suspend);
    const run = async () => {
      if (!alive || Object.values(useAppStore.getState().runningSessions).some(Boolean)) return;
      if (pending) { again = true; return; }
      pending = true;
      try {
        const account = await api.nexcutAccountStatus();
        if (!alive || !account.loggedIn || account.user?.id !== accountId) return;
        const styles = await api.listNexcutStyles();
        for (const style of styles) {
          if (!alive || !style.distilled) continue;
          const learning = await api.nexcutStyleLearning(style.name);
          if (!alive) return;
          await collectStyleEditAnalyses(style.name, learning, accountId, () => alive);
          if (await collectStyleRedistillation(style.name, learning, accountId, () => alive)) continue;
          if (!styleNeedsRedistillation(learning)) continue;
          const detail = await api.readNexcutStyle(style.name);
          if (!alive) return;
          await startStyleRedistillation(style.name, detail.profile, learning, accountId, () => alive);
          break;
        }
      } catch (error) { if (alive) console.warn("[nexcut] incremental style preview is paused", error instanceof Error ? error.message : "unknown failure"); }
      finally { pending = false; if (alive && again) { again = false; queueMicrotask(() => void run()); } }
    };
    const changed = subscribeStyleLearning(() => void run());
    let running = JSON.stringify(useAppStore.getState().runningSessions);
    const sessions = useAppStore.subscribe(state => {
      const next = JSON.stringify(state.runningSessions);
      if (next !== running) { running = next; void run(); }
    });
    void run();
    return () => { alive = false; window.removeEventListener(ACCOUNT_EVENT, suspend); changed(); sessions(); };
  }, [accountId, accountEpoch]);
  return null;
}
