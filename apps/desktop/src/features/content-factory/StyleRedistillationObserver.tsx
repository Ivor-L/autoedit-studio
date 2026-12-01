import { useEffect } from "react";
import { styleNeedsRedistillation } from "@pi-desktop/shared";
import { api } from "../../lib/api";
import { collectStyleEditAnalyses } from "./styleEditAnalysis";
import { useAppStore } from "../../stores/app-store";
import { collectStyleRedistillation, startStyleRedistillation } from "./styleRedistillation";

/** One sequential idle job. The persisted admission survives navigation/restart without replay. */
export function StyleRedistillationObserver({ accountId }: { accountId: string | null }) {
  useEffect(() => {
    if (!accountId) return;
    let alive = true, pending = false;
    const run = async () => {
      if (!alive || pending || Object.values(useAppStore.getState().runningSessions).some(Boolean)) return;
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
      finally { pending = false; }
    };
    const timer = setInterval(() => void run(), 30_000);
    return () => { alive = false; clearInterval(timer); };
  }, [accountId]);
  return null;
}
