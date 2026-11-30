import { useEffect, useRef, useState } from "react";
import { Badge, Button } from "../../components/ui";
import { engineStatus, hasEngineBridge, type EditingState } from "./engine-client";
import type { AutoeditText } from "./text";

/** One visible lifecycle state; readiness refreshes reads, never submits jobs. */
export function EngineServiceStatus({ tx, onReady }: { tx: AutoeditText; onReady: () => void }) {
  const [state, setState] = useState<EditingState>({ state: "starting" });
  const [retrying, setRetrying] = useState(false);
  const callback = useRef(onReady); callback.current = onReady;
  const ready = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    if (!hasEngineBridge()) return;
    let pending = false;
    const refresh = async () => {
      if (pending) return; pending = true;
      try {
        const next = await engineStatus();
        if (!alive.current) return;
        setState(next);
        if (next.state === "ready" && !ready.current) callback.current();
        ready.current = next.state === "ready";
      } catch { if (alive.current) { ready.current = false; setState({ state: "unavailable" }); } }
      finally { pending = false; }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 5000);
    return () => { alive.current = false; window.clearInterval(timer); };
  }, []);
  if (!hasEngineBridge() || state.state === "ready") return null;
  const unavailable = state.state !== "starting";
  const label = state.state === "starting" ? tx.engineStarting : state.state === "incompatible" ? tx.engineIncompatible
      : state.code === "NEXCUT_ENGINE_NOT_CONFIGURED" || state.code === "NEXCUT_ENGINE_CONFIG_INVALID" ? tx.engineSetupRequired : tx.engineDown;
  return <div className="autoedit-engine-status" role="status" data-engine-state={state.state}>
    <Badge>{label}</Badge>
    {unavailable ? <Button disabled={retrying} onClick={() => {
      setRetrying(true);
      void engineStatus(true).then(next => {
        if (!alive.current) return;
        setState(next);
        if (next.state === "ready") { ready.current = true; callback.current(); }
      }, () => { if (alive.current) setState({ state: "failed" }); }).finally(() => { if (alive.current) setRetrying(false); });
    }}>{tx.retry}</Button> : null}
  </div>;
}
