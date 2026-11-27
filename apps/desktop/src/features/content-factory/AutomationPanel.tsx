import { useEffect, useRef, useState } from "react";
import { Badge, Button } from "../../components/ui";
import { automation, recommendationOnlyAvailable, type AutomationState } from "./automation";
import { AutomationEditor } from "./AutomationEditor";
import { AutomationHistory } from "./AutomationHistory";
import { AutomationNotices } from "./AutomationNotices";
import { automationError, useAutomationText } from "./automationText";
import type { ContentDirection } from "./discovery";
import { Modal } from "./FactoryParts";
import { FactorySkeleton, showInitialSkeleton } from "./FactorySkeleton";
import { useFactoryText } from "./text";
import "./automation.css";

type Props = { accountId: string | null; direction: ContentDirection | null; onOpenRecommendations: () => void; onOpenMaterials?: () => void };
// Keying the whole scope also destroys consent, pages, detail and notice requests on account switch.
export function AutomationPanel(props: Props) { return <AccountAutomation key={props.accountId ?? "signed-out"} {...props} />; }
function AccountAutomation({ accountId, direction, onOpenRecommendations, onOpenMaterials }: Props) {
  const tx = useAutomationText(), factoryTx = useFactoryText();
  const trigger = useRef<HTMLButtonElement>(null);
  const [state, setState] = useState<AutomationState | null>(null), [error, setError] = useState<string | null>(null), [loading, setLoading] = useState(Boolean(accountId));
  const [expanded, setExpanded] = useState(false);
  const [editor, setEditor] = useState(false), [history, setHistory] = useState(false), [notices, setNotices] = useState(false), [runId, setRunId] = useState<string | null>(null), [pausing, setPausing] = useState(false);
  const alive = useRef(true), readSequence = useRef(0), reading = useRef(false), writing = useRef(false);
  const readController = useRef<AbortController | null>(null);
  const refresh = async () => {
    if (!accountId || reading.current || writing.current) return;
    reading.current = true; const at = ++readSequence.current; setLoading(true);
    const controller = new AbortController(); readController.current = controller;
    try {
      const value = await automation.state(controller.signal);
      if (alive.current && at === readSequence.current) { setState(value); setError(null); }
    } catch (err) { if (alive.current && at === readSequence.current) setError(automationError(err, tx)); }
    finally { if (at === readSequence.current) { reading.current = false; readController.current = null; if (alive.current) setLoading(false); } }
  };
  useEffect(() => {
    alive.current = true;
    if (accountId) void refresh();
    const timer = accountId ? setInterval(() => { if (document.visibilityState !== "hidden") void refresh(); }, 60000) : null;
    return () => { alive.current = false; readSequence.current += 1; readController.current?.abort(); reading.current = false; if (timer) clearInterval(timer); };
    // Read-only bounded polling; account changes remount this scope.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountId]);
  const saved = (value: AutomationState) => {
    if (!alive.current) return;
    readSequence.current += 1; readController.current?.abort(); reading.current = false; setLoading(false); setState(value); setError(null); setEditor(false);
  };
  const pause = async () => {
    if (!state?.config || writing.current || !accountId) return;
    writing.current = true; readSequence.current += 1; readController.current?.abort(); reading.current = false; setLoading(false); setPausing(true); setError(null);
    try { const value = await automation.pause(state.config.revision); if (alive.current) saved(value); }
    catch (err) { if (alive.current) setError(automationError(err, tx)); }
    finally { writing.current = false; if (alive.current) setPausing(false); }
  };
  const available = state ? recommendationOnlyAvailable(state) : false;
  const needsConfirmation = Boolean(state?.config?.enabled && state.config.recommendationOnlyAuthorized !== true);
  const openRun = (id: string) => { setRunId(id); setHistory(true); };
  const closeDetails = () => { if (!editor && !pausing) setExpanded(false); };
  const openRecommendations = () => { if (!editor && !pausing) { setExpanded(false); onOpenRecommendations(); } };
  const openMaterials = () => { if (!editor && !pausing) { setExpanded(false); (onOpenMaterials ?? onOpenRecommendations)(); } };
  useEffect(() => {
    if (!expanded) return;
    const dialog = document.querySelector<HTMLElement>("[data-automation-details]")?.closest<HTMLElement>('[role="dialog"]');
    const controls = () => dialog ? [...dialog.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), summary, [tabindex="0"]')].filter((node) => node.getClientRects().length) : [];
    controls()[0]?.focus();
    const trap = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !dialog) return;
      const items = controls(), first = items[0], last = items.at(-1);
      if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener("keydown", trap);
    return () => { document.removeEventListener("keydown", trap); trigger.current?.focus(); };
  }, [expanded]);
  return <section data-automation-panel className="cf-automation">
    <Button ref={trigger} size="sm" data-action="toggle-automation-details" disabled={editor || pausing} aria-expanded={expanded} aria-haspopup="dialog"
      aria-busy={loading} title={!accountId ? tx.login : error || (needsConfirmation ? tx.needsConfirmation : state?.config?.enabled ? tx.enabled : tx.disabled)} onClick={() => setExpanded(true)}>
      {tx.title}<span data-automation-unread hidden={!state?.unreadCount} className="cf-automation-unread-badge">{state?.unreadCount ?? 0}</span>
    </Button>
    {expanded ? <Modal title={tx.title} tx={factoryTx} onClose={closeDetails} footer={
      <Button data-action="close-automation-details" disabled={editor || pausing} onClick={closeDetails}>{tx.close}</Button>
    }>
    <div data-automation-details className="cf-automation-details">
    <section className="cf-automation-overview" data-automation-overview>
      <h3>{tx.purpose}</h3>
      <p className="cf-automation-muted">{tx.description}</p>
      {!accountId ? <p>{tx.login}</p> : null}{showInitialSkeleton(loading, Boolean(state), error) ? <FactorySkeleton variant="compact" /> : null}
      {error ? <><p role="alert">{error}</p><Button data-action="retry-automation-state" disabled={loading || pausing} onClick={() => void refresh()}>{tx.retry}</Button></> : null}
      {state ? <>
        <div className="cf-automation-row"><Badge tone={available && state.config?.enabled && !needsConfirmation ? "success" : "neutral"}>
          {!available ? tx.unavailable : needsConfirmation ? tx.needsConfirmation : state.config?.enabled ? tx.enabled : tx.disabled}
        </Badge></div>
        {!available ? <p role="status" data-automation-worker-off>{tx.workerOff}</p> : null}
        {needsConfirmation ? <p role="status" data-automation-confirmation-required>{tx.modeChange}</p> : null}
        {state.config ? <dl className="cf-automation-summary">
          <div><dt>{tx.whatToDo}</dt><dd>{[state.config.collect ? tx.collect : null, state.config.recommend ? tx.recommend : null].filter(Boolean).join(" · ") || tx.none}</dd></div>
          <div><dt>{tx.whenToRun}</dt><dd>{state.config.frequency === "daily" ? tx.daily : `${tx.weekly} ${tx.weekdays[state.config.weekday] ?? ""}`} {state.config.time} · {state.config.timezone}</dd></div>
        </dl> : null}
      </> : null}
      <div className="cf-automation-row cf-automation-primary-actions">
        <Button variant={available ? "secondary" : "primary"} data-action="automation-open-materials" disabled={editor || pausing} onClick={openMaterials}>{tx.findNow}</Button>
        <Button variant={available ? "primary" : "secondary"} data-action="open-automation" disabled={!accountId || !state || pausing || editor} aria-expanded={editor}
          onClick={() => setEditor(true)}>{!available ? tx.prepare : state?.config ? tx.editSettings : tx.setSchedule}</Button>
        {state?.config?.enabled ? <Button data-action="pause-automation" disabled={pausing || editor} onClick={() => void pause()}>{pausing ? tx.saving : tx.pause}</Button> : null}
      </div>
    </section>
    {state ? <>
      <details className="cf-automation-usage" data-automation-usage>
        <summary>{tx.usageDetails}</summary>
        <p className="cf-automation-muted">{tx.utc}</p>
        <dl className="cf-automation-metrics">{(["dayCredits", "monthCredits", "dayRequests", "monthRequests"] as const).map((key) => <div key={key}><dt>{tx[key]}</dt><dd>{state.usage[key]}</dd></div>)}</dl>
        <p className="cf-automation-muted">{tx.usageHint}</p>
        {state.config ? <dl className="cf-automation-metrics"><div><dt>{tx.nextRun}</dt><dd>{state.config.nextRunAt ?? tx.none}</dd></div><div><dt>{tx.lastRun}</dt><dd>{state.config.lastRunAt ?? "—"}</dd></div></dl> : null}
      </details>
      <div className="cf-automation-row cf-automation-secondary-actions">
        <Button size="sm" data-action="open-automation-history" aria-expanded={history} onClick={() => { setRunId(null); setHistory((old) => !old); }}>{tx.history}</Button>
        <Button size="sm" data-action="open-automation-notices" aria-expanded={notices} onClick={() => setNotices((old) => !old)}>{tx.notices}{state.unreadCount ? ` · ${state.unreadCount}` : ""}</Button>
        <Button size="sm" data-action="automation-open-recommendations" disabled={editor || pausing} onClick={openRecommendations}>{tx.manual}</Button>
      </div>
    </> : <Button data-action="automation-open-recommendations" onClick={openRecommendations}>{tx.manual}</Button>}
    {editor && state && accountId ? <AutomationEditor state={state} direction={direction} onSaved={saved} onRefresh={() => void refresh()} onClose={() => setEditor(false)} /> : null}
    {history && accountId ? <AutomationHistory initialRunId={runId} onClearRun={() => setRunId(null)} onOpenRecommendations={openRecommendations} onClose={() => { setHistory(false); setRunId(null); }} /> : null}
    {notices && accountId ? <AutomationNotices onRead={() => { readSequence.current += 1; readController.current?.abort(); reading.current = false; setLoading(false); setState((old) => old ? { ...old, unreadCount: Math.max(0, old.unreadCount - 1) } : old); }} onOpenRun={openRun} onOpenRecommendations={openRecommendations} onClose={() => setNotices(false)} /> : null}
    </div>
    </Modal> : null}
  </section>;
}
