import { useEffect } from "react";
import { hasEngineBridge } from "../autoedit/engine-client";
import { ACCOUNT_EVENT } from "../autoedit/AutoeditAccount";
import { localTranscription, LOCAL_TRANSCRIPT_EVENT } from "./localTranscription";

/** Invisible completion observer. GET only: engine owns authorized cloud/legacy local work; this never grants consent. */
export function LocalTranscriptionObserver() {
  useEffect(() => {
    if (!hasEngineBridge()) return;
    let alive = true, epoch = 0, completed: number | null = null;
    let request: AbortController | null = null;
    const read = async () => {
      if (request) return;
      const controller = new AbortController(), at = epoch;
      request = controller;
      try {
        const state = await localTranscription.status(controller.signal);
        if (!alive || at !== epoch || controller.signal.aborted) return;
        if (completed !== null && state.completedCount > completed) window.dispatchEvent(new Event(LOCAL_TRANSCRIPT_EVENT));
        completed = state.completedCount;
      } catch { /* No popup, authorization or paid retry; source-specific status remains truthful. */ }
      finally { if (request === controller) request = null; }
    };
    const changed = () => { epoch++; request?.abort(); request = null; completed = null; void read(); };
    window.addEventListener(ACCOUNT_EVENT, changed);
    void read();
    const timer = window.setInterval(() => { if (document.visibilityState !== "hidden") void read(); }, 5000);
    return () => { alive = false; epoch++; request?.abort(); clearInterval(timer); window.removeEventListener(ACCOUNT_EVENT, changed); };
  }, []);
  return null;
}
