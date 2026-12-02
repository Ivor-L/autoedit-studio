import { useEffect, useState } from "react";
import { ACCOUNT_EVENT } from "../autoedit/AutoeditAccount";
import { useFactory } from "./store";
import { collectStyleFinals, subscribeStyleFinals } from "./styleFinal";
export { styleFinalInput } from "./styleFinal";

/** Explicit final events only. Ordinary factory changes never scan/write style files. */
export function StyleFeedbackObserver({ accountId }: { accountId: string | null }) {
  const { status } = useFactory();
  const [accountEpoch, setAccountEpoch] = useState(0);
  useEffect(() => {
    if (!status.ready || !accountId) return;
    let alive = true;
    const suspend = () => { alive = false; setAccountEpoch(value => value + 1); };
    window.addEventListener(ACCOUNT_EVENT, suspend);
    const run = () => { void collectStyleFinals(accountId, () => alive).catch(error => { if (alive) console.warn("[nexcut] final learning paused", error instanceof Error ? error.name : "Error"); }); };
    const unsubscribe = subscribeStyleFinals(run); run();
    return () => { alive = false; window.removeEventListener(ACCOUNT_EVENT, suspend); unsubscribe(); };
  }, [accountId, accountEpoch, status.ready]);
  return null;
}
