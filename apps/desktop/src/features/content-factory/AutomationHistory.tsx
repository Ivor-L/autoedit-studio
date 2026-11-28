import { useEffect, useRef, useState } from "react";
import { Badge, Button, Panel } from "../../components/ui";
import { automation, type AutomationRun } from "./automation";
import { automationError, useAutomationText } from "./automationText";
import { FactorySkeleton, showInitialSkeleton } from "./FactorySkeleton";

export function mergeAutomationItems<T extends { id: string }>(previous: T[], incoming: T[]): T[] {
  const merged = new Map(previous.map((item) => [item.id, item]));
  for (const item of incoming) merged.set(item.id, item);
  return [...merged.values()].slice(0, 200);
}
export function AutomationHistory({ initialRunId, onOpenRecommendations, onClose, onClearRun }: { initialRunId: string | null; onOpenRecommendations: () => void; onClose: () => void; onClearRun: () => void }) {
  const tx = useAutomationText();
  const [items, setItems] = useState<AutomationRun[]>([]), [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false), [loaded, setLoaded] = useState(false);
  const [initialRead, setInitialRead] = useState(true);
  const [selected, setSelected] = useState(initialRunId), [run, setRun] = useState<AutomationRun | null>(null), [detailError, setDetailError] = useState<string | null>(null), [detailAttempt, setDetailAttempt] = useState(0);
  const alive = useRef(true), locked = useRef(false), seen = useRef(new Set<string>());
  const read = async (next?: string) => {
    if (locked.current) return;
    locked.current = true; setBusy(true); setError(null);
    try {
      const page = await automation.runs(next);
      if (alive.current) {
        if (next) seen.current.add(next);
        setItems((old) => mergeAutomationItems(old, page.items));
        setCursor(page.nextCursor && !seen.current.has(page.nextCursor) ? page.nextCursor : null); setLoaded(true);
      }
    } catch (err) { if (alive.current) setError(automationError(err, tx)); }
    finally { locked.current = false; if (alive.current) { setBusy(false); setInitialRead(false); } }
  };
  useEffect(() => {
    alive.current = true; void read();
    return () => { alive.current = false; };
    // One read on opening; pagination and retry are explicit, never execution.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { setSelected(initialRunId); }, [initialRunId]);
  useEffect(() => {
    if (!selected) return;
    let cancelled = false; setRun(null); setDetailError(null);
    void automation.run(selected).then((value) => { if (!cancelled) setRun(value); })
      .catch((err) => { if (!cancelled) setDetailError(automationError(err, tx)); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, detailAttempt]);
  return <section data-automation-history><Panel><div className="cf-automation-row"><h3>{tx.history}</h3><Button onClick={onClose}>{tx.close}</Button></div>
    {showInitialSkeleton(busy && initialRead, loaded || items.length > 0, error) ? <FactorySkeleton variant="compact" /> : busy ? <p role="status">{tx.loading}</p> : null}{error ? <p role="alert">{error}</p> : null}
    {error ? <Button data-action="retry-automation-history" disabled={busy} onClick={() => void read(loaded ? cursor ?? undefined : undefined)}>{tx.retry}</Button> : null}
    {loaded && !items.length ? <p>{tx.empty}</p> : null}
    <div className="cf-automation-list">{items.map((item) => <div data-automation-run={item.id} key={item.id} className="cf-automation-record"><Badge tone={item.status === "failed" || item.status === "uncertain" ? "warning" : "neutral"}>{tx[item.status]}</Badge><time>{item.scheduledAt}</time><span>{tx.chargedCredits}: {item.chargedCredits}</span><Button data-action="automation-run-detail" onClick={() => setSelected(item.id)}>{tx.detail}</Button></div>)}</div>
    {cursor && items.length < 200 ? <Button data-action="more-automation-runs" disabled={busy} onClick={() => void read(cursor)}>{tx.more}</Button> : null}
    {selected ? <section data-automation-run-detail={selected} className="cf-automation-preview"><h4>{tx.detail}</h4>{detailError ? <><p role="alert">{detailError}</p><Button data-action="retry-automation-run" onClick={() => setDetailAttempt((old) => old + 1)}>{tx.retry}</Button></> : !run ? <p role="status">{tx.loading}</p> : <>
      <Badge>{tx[run.status]}</Badge><dl className="cf-automation-metrics">{(["configRevision", "directionRevision", "scheduledAt", "startedAt", "completedAt", "requestCount", "chargedCredits", "reservedCredits", "itemCount", "collectionJobId", "recommendationJobId", "reason"] as const).filter((key) => key !== "collectionJobId" || run.collectionJobId).map((key) => <div key={key}><dt>{tx[key]}</dt><dd>{run[key] ?? "—"}</dd></div>)}</dl>
      {run.batchId ? <Button data-action="automation-run-recommendations" onClick={onOpenRecommendations}>{tx.manual}</Button> : null}</>}
      <p className="cf-automation-muted">{tx.pauseHint}</p><Button data-action="close-automation-run" onClick={() => { setSelected(null); onClearRun(); }}>{tx.close}</Button>
    </section> : null}
  </Panel></section>;
}
