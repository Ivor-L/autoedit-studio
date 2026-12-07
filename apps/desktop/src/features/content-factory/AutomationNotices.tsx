import { useEffect, useRef, useState } from "react";
import { Badge, Button, Panel } from "../../components/ui";
import { automation, type AutomationNotice } from "./automation";
import { automationError, useAutomationText } from "./automationText";
import { mergeAutomationItems } from "./AutomationHistory";
import { FactorySkeleton, showInitialSkeleton } from "./FactorySkeleton";

export function AutomationNotices({ onRead, onOpenRun, onOpenRecommendations, onClose }: { onRead: () => void; onOpenRun: (id: string) => void; onOpenRecommendations: () => void; onClose: () => void }) {
  const tx = useAutomationText();
  const [items, setItems] = useState<AutomationNotice[]>([]), [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false), [loaded, setLoaded] = useState(false), [reading, setReading] = useState<string[]>([]);
  const [initialRead, setInitialRead] = useState(true);
  const alive = useRef(true), locked = useRef(false), marking = useRef(new Set<string>()), seen = useRef(new Set<string>());
  const read = async (next?: string) => {
    if (locked.current) return;
    locked.current = true; setBusy(true); setError(null);
    try {
      const page = await automation.notices(next);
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
    // Fetch only when the notice section is mounted and visible.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const mark = async (item: AutomationNotice) => {
    if (item.readAt || marking.current.has(item.id)) return;
    marking.current.add(item.id); setReading([...marking.current]); setError(null);
    try {
      const result = await automation.markRead(item.id);
      if (alive.current) {
        setItems((old) => old.map((value) => value.id === item.id ? result.item : value));
        if (result.item.readAt) onRead();
      }
    } catch (err) { if (alive.current) setError(automationError(err, tx)); }
    finally { marking.current.delete(item.id); if (alive.current) setReading([...marking.current]); }
  };
  return <section data-automation-notices><Panel><div className="cf-automation-row"><h3>{tx.notices}</h3><Button onClick={onClose}>{tx.close}</Button></div>
    {showInitialSkeleton(busy && initialRead, loaded || items.length > 0, error) ? <FactorySkeleton variant="compact" /> : busy ? <p role="status">{tx.loading}</p> : null}{error ? <p role="alert">{error}</p> : null}
    {error ? <Button data-action="retry-automation-notices" disabled={busy} onClick={() => void read(loaded ? cursor ?? undefined : undefined)}>{tx.retry}</Button> : null}
    {loaded && !items.length ? <p>{tx.empty}</p> : null}
    <div className="cf-automation-list">{items.map((item) => <div key={item.id} data-automation-notice={item.id} className="cf-automation-record"><Badge>{tx[item.kind]}</Badge><span>{item.message}</span><time>{item.createdAt}</time>
      <Button data-action="open-automation-notice" onClick={() => item.batchId ? onOpenRecommendations() : onOpenRun(item.runId)}>{item.batchId ? tx.manual : tx.openRun}</Button>
      <Button data-action="read-automation-notice" disabled={Boolean(item.readAt) || reading.includes(item.id)} onClick={() => void mark(item)}>{item.readAt ? tx.readDone : tx.read}</Button>
    </div>)}</div>
    {cursor && items.length < 200 ? <Button data-action="more-automation-notices" disabled={busy} onClick={() => void read(cursor)}>{tx.more}</Button> : null}
  </Panel></section>;
}
