import { useEffect } from "react";
import { profileEnhancement } from "./profiles";
import { observeProfileGeneration, useProfiles, useProfileScope } from "./profileStore";
import { profileScope, scopeIsCurrent } from "./profileScope";

/** Read-only app-owned observation. Never re-admits a paid generation on mount or retry. */
export function ProfileGenerationObserver() {
  const state = useProfiles(), scopeState = useProfileScope();
  const ids = state.profiles.filter(p => p.generation?.jobId && ["queued", "processing", "uncertain"].includes(p.generation.status)).map(p => [p.id, p.generation!.jobId!] as const);
  const signature = JSON.stringify([state.accountId, scopeState.epoch, ids]);
  useEffect(() => {
    if (!ids.length) return;
    const scope = profileScope(), controller = new AbortController(); let stopped = false, timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      for (const [id, job] of ids) {
        if (stopped || !scopeIsCurrent(scope)) return;
        try { const value = await profileEnhancement.job(id, job, controller.signal); if (!stopped && scopeIsCurrent(scope)) await observeProfileGeneration(value); }
        catch (error) { if (!controller.signal.aborted) console.warn("[profiles] generation observation failed", error instanceof Error ? error.name : "Error"); }
      }
      if (!stopped && scopeIsCurrent(scope)) timer = setTimeout(() => void tick(), 2000);
    };
    void tick(); return () => { stopped = true; controller.abort(); clearTimeout(timer); };
    // The signature freezes only owned job identities; render changes never resubmit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);
  return null;
}
