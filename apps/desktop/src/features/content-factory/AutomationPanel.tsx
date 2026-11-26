import { useEffect, useRef, useState } from "react";
import { Badge, Button, Panel } from "../../components/ui";
import { automation, type AutomationState } from "./automation";
import { AutomationEditor } from "./AutomationEditor";
import { AutomationHistory } from "./AutomationHistory";
import { AutomationNotices } from "./AutomationNotices";
import { automationError, useAutomationText } from "./automationText";
import type { ContentDirection } from "./discovery";
import "./automation.css";

type Props = { accountId: string | null; direction: ContentDirection | null; onOpenRecommendations: () => void };
// Keying the whole scope also destroys consent, pages, detail and notice requests on account switch.
export function AutomationPanel(props: Props) { return <AccountAutomation key={props.accountId ?? "signed-out"} {...props} />; }
function AccountAutomation({ accountId, direction, onOpenRecommendations }: Props) {
  const tx = useAutomationText();
  const [state, setState] = useState<AutomationState | null>(null), [error, setError] = useState<string | null>(null), [loading, setLoading] = useState(Boolean(accountId));
  const [editor, setEditor] = useState(false), [history, setHistory] = useState(false), [notices, setNotices] = useState(false), [runId, setRunId] = useState<string | null>(null), [pausing, setPausing] = useState(false);
  const alive = useRef(true), readSequence = useRef(0), reading = useRef(false), writing = useRef(false);
  const refresh = async () => {
    if (!accountId || reading.current || writing.current) return;
    reading.current = true; const at = ++readSequence.current; setLoading(true);
    try {
      const value = await automation.state();
      if (alive.current && at === readSequence.current) { setState(value); setError(null); }
    } catch (err) { if (alive.current && at === readSequence.current) setError(automationError(err, tx)); }
    finally { reading.current = false; if (alive.current && at === readSequence.current) setLoading(false); }
  };
  useEffect(() => {
    alive.current = true;
    if (accountId) void refresh();
    const timer = accountId ? setInterval(() => { if (document.visibilityState !== "hidden") void refresh(); }, 60000) : null;
    return () => { alive.current = false; readSequence.current += 1; if (timer) clearInterval(timer); };
    // Read-only bounded polling; account changes remount this scope.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountId]);
  const saved = (value: AutomationState) => {
    if (!alive.current) return;
    readSequence.current += 1; setLoading(false); setState(value); setError(null); setEditor(false);
  };
  const pause = async () => {
    if (!state?.config || writing.current || !accountId) return;
    writing.current = true; readSequence.current += 1; setLoading(false); setPausing(true); setError(null);
    try { const value = await automation.pause(state.config.revision); if (alive.current) saved(value); }
    catch (err) { if (alive.current) setError(automationError(err, tx)); }
    finally { writing.current = false; if (alive.current) setPausing(false); }
  };
  const openRun = (id: string) => { setRunId(id); setHistory(true); };
  return <section data-automation-panel className="cf-automation">
    <Panel><header className="cf-automation-row"><h3>{tx.title}</h3><Badge tone={state?.config?.enabled ? "success" : "neutral"}>{state?.config?.enabled ? tx.enabled : tx.disabled}</Badge>
      <span data-automation-unread>{tx.unread}: {state?.unreadCount ?? 0}</span>
      <Button data-action="open-automation" disabled={!accountId || !state || pausing || editor} aria-expanded={editor} onClick={() => setEditor(true)}>{tx.settings}</Button>
    </header>
      <p className="cf-automation-muted">{tx.serverOwned}</p>
      {!accountId ? <p>{tx.login}</p> : null}{loading ? <p role="status">{tx.loading}</p> : null}
      {error ? <><p role="alert">{error}</p><Button data-action="retry-automation-state" disabled={loading || pausing} onClick={() => void refresh()}>{tx.retry}</Button></> : null}
      {state ? <>
        {!state.workerAvailable ? <p role="status" data-automation-worker-off>{tx.workerOff}</p> : null}
        {state.legacyScheduleActive ? <p role="status">{tx.legacy}</p> : null}
        {state.config ? <dl className="cf-automation-metrics"><div><dt>{tx.revision}</dt><dd>{state.config.revision}</dd></div><div><dt>{tx.directionRevision}</dt><dd>{state.config.directionRevision}</dd></div><div><dt>{tx.nextRun}</dt><dd>{state.config.nextRunAt ?? tx.none}</dd></div><div><dt>{tx.lastRun}</dt><dd>{state.config.lastRunAt ?? "—"}</dd></div><div><dt>{tx.timezone}</dt><dd>{state.config.timezone}</dd></div></dl> : null}
        <h4>{tx.usage}</h4><p>{tx.utc}</p><dl className="cf-automation-metrics">{(["dayCredits", "monthCredits", "dayRequests", "monthRequests"] as const).map((key) => <div key={key}><dt>{tx[key]}</dt><dd>{state.usage[key]}</dd></div>)}</dl><p className="cf-automation-muted">{tx.usageHint}</p>
        <div className="cf-automation-row">
          {state.config?.enabled ? <Button data-action="pause-automation" disabled={pausing || editor} onClick={() => void pause()}>{pausing ? tx.saving : tx.pause}</Button> : null}
          <Button data-action="open-automation-history" aria-expanded={history} onClick={() => { setRunId(null); setHistory((old) => !old); }}>{tx.history}</Button>
          <Button data-action="open-automation-notices" aria-expanded={notices} onClick={() => setNotices((old) => !old)}>{tx.notices}</Button>
        </div>
      </> : null}
      <p className="cf-automation-muted">{tx.readFree}</p><Button data-action="automation-open-recommendations" onClick={onOpenRecommendations}>{tx.manual}</Button>
    </Panel>
    {editor && state && accountId ? <AutomationEditor state={state} direction={direction} onSaved={saved} onRefresh={() => void refresh()} onClose={() => setEditor(false)} /> : null}
    {history && accountId ? <AutomationHistory initialRunId={runId} onClearRun={() => setRunId(null)} onOpenRecommendations={onOpenRecommendations} onClose={() => { setHistory(false); setRunId(null); }} /> : null}
    {notices && accountId ? <AutomationNotices onRead={() => { readSequence.current += 1; setLoading(false); setState((old) => old ? { ...old, unreadCount: Math.max(0, old.unreadCount - 1) } : old); }} onOpenRun={openRun} onOpenRecommendations={onOpenRecommendations} onClose={() => setNotices(false)} /> : null}
  </section>;
}
