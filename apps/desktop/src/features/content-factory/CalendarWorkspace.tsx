import { useEffect, useMemo, useRef, useState } from "react";
import { Badge, Button, Panel, SegmentedControl } from "../../components/ui";
import { calendar, calendarInput, type CalendarInput, type CalendarItem } from "./calendar";
import { calendarDays, canMoveCalendarItem, dateLabel, defaultCalendarInput, localDate, mergeCalendarItem, shiftCalendar, type CalendarDrag, type CalendarView } from "./calendarModel";
import { calendarError, useCalendarText } from "./calendarText";
import { CalendarEditor } from "./CalendarEditor";
import { calendarRecoveryEditor, readCalendarMutation, type CalendarMutation } from "./calendarRecovery";
import { CalendarGrid } from "./CalendarGrid";
import { useCalendarEntryDrag } from "./useCalendarEntryDrag";
import { CalendarIdeas } from "./CalendarIdeas";
import { calendarCandidates, calendarTopics } from "./calendarCandidates";
import { useFactory } from "./store";
import { useFactoryText } from "./text";
import { CalendarPlanner } from "./CalendarPlanner";
import type { ContentDirection, TopicCandidate } from "./discovery";
import { openCalendarProject } from "./calendarProjects";
import { FactorySkeleton, showInitialSkeleton } from "./FactorySkeleton";
import "./calendar.css";

type Props = { accountId: string | null; direction: ContentDirection | null; entryId?: string | null };
export function CalendarWorkspace(props: Props) { return <AccountCalendar key={props.accountId ?? "signed-out"} {...props} />; }
function AccountCalendar({ accountId, direction, entryId }: Props) {
  const { tx, locale } = useCalendarText();
  const factoryTx = useFactoryText();
  const { state: factory } = useFactory();
  const today = localDate();
  const [anchor, setAnchor] = useState(today), [selected, setSelected] = useState(today), [view, setView] = useState<CalendarView>("week");
  const days = useMemo(() => calendarDays(anchor, view), [anchor, view]);
  const from = days[0], to = days[days.length - 1];
  const [items, setItems] = useState<CalendarItem[]>([]), [topics, setTopics] = useState<TopicCandidate[]>([]);
  const candidates = accountId ? calendarCandidates(factory.projects, topics, accountId, direction?.platform || "抖音", factoryTx.untitled) : [];
  const [production, setProduction] = useState(false);
  const [worker, setWorker] = useState(false), [loading, setLoading] = useState(Boolean(accountId)), [available, setAvailable] = useState(false);
  const [error, setError] = useState<string | null>(null), [note, setNote] = useState<string | null>(null);
  const [initialRead, setInitialRead] = useState(true);
  const [editor, setEditor] = useState<{ initial: CalendarInput; item?: CalendarItem; recovery?: CalendarMutation } | null>(null), [planner, setPlanner] = useState(false);
  const [recoveryBlocked, setRecoveryBlocked] = useState(false);
  const [busy, setBusy] = useState(false), [attempt, setAttempt] = useState(0);
  const alive = useRef(true), mutation = useRef(false), sequence = useRef(0), labels = useRef(tx);
  labels.current = tx;
  const dialog = useRef(false); dialog.current = Boolean(editor || planner);
  useEffect(() => {
    if (!accountId) return;
    try {
      const pending = readCalendarMutation(accountId);
      if (pending) { setAnchor(pending.input.date); setSelected(pending.input.date); setEditor(calendarRecoveryEditor(pending)); return; }
    } catch { setRecoveryBlocked(true); setNote(labels.current.recoveryUnavailable); return; }
    if (!entryId) return;
    const controller = new AbortController();
    void calendar.get(entryId, controller.signal).then(({ item }) => {
      if (!controller.signal.aborted) { setAnchor(item.date); setSelected(item.date); setEditor({ initial: calendarInput(item), item }); }
    }).catch((err) => { if (!controller.signal.aborted) setError(calendarError(err, labels.current)); });
    return () => controller.abort();
  }, [accountId, entryId]);
  useEffect(() => { alive.current = true; return () => { alive.current = false; sequence.current += 1; }; }, []);
  useEffect(() => {
    if (!accountId) return;
    let cancelled = false;
    void calendarTopics().then((value) => { if (!cancelled) setTopics(value); });
    return () => { cancelled = true; };
  }, [accountId, attempt]);
  useEffect(() => {
    if (!accountId) return;
    let cancelled = false, reading = false;
    const controller = new AbortController();
    setItems([]); setLoading(true); setAvailable(false); setError(null);
    const read = async () => {
      if (reading || mutation.current) return;
      reading = true; const at = ++sequence.current;
      try {
        const result = await calendar.list(from, to, controller.signal);
        if (!cancelled && at === sequence.current) { setItems(result.items); setWorker(result.workerAvailable); setProduction(result.productionAvailable === true); setAvailable(true); setError(null); }
      } catch (err) { if (!cancelled && at === sequence.current) setError(calendarError(err, labels.current)); }
      finally { reading = false; if (!cancelled && at === sequence.current) { setLoading(false); setInitialRead(false); } }
    };
    void read();
    const timer = setInterval(() => { if (!dialog.current && document.visibilityState !== "hidden") void read(); }, 20000);
    return () => { cancelled = true; controller.abort(); clearInterval(timer); };
    // Dialogs freeze their revision snapshot; close/refresh explicitly reads the current server state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountId, from, to, attempt]);
  const open = (date: string, source: Partial<CalendarInput> = {}) => {
    setSelected(date); setNote(null);
    setEditor({ initial: { ...defaultCalendarInput(date, direction?.platform), ...source } });
  };
  const saved = (item: CalendarItem) => {
    sequence.current += 1; setLoading(false); setItems((old) => mergeCalendarItem(old, item)); setSelected(item.date); setEditor(null); setError(null);
  };
  const move = async (item: CalendarItem, date: string) => {
    if (mutation.current || !canMoveCalendarItem(item) || item.date === date) return;
    mutation.current = true; sequence.current += 1; setBusy(true); setError(null); setLoading(false);
    try {
      // Timing changes invalidate unattended authorization. The user must explicitly review it again.
      const result = await calendar.update(item.id, { ...calendarInput(item), date, autoGenerate: false }, item.revision);
      if (alive.current) { setItems((old) => mergeCalendarItem(old, result.item)); setSelected(date); if (item.autoGenerate) setNote(tx.reauthorize); }
    } catch (err) { if (alive.current) setError(calendarError(err, tx)); }
    finally { mutation.current = false; if (alive.current) setBusy(false); }
  };
  const cancelEntry = async (item: CalendarItem) => {
    const latest = items.find(value => value.id === item.id);
    if (mutation.current || recoveryBlocked || loading || !available || !accountId || dialog.current || !alive.current
      || !latest || latest.revision !== item.revision || !canMoveCalendarItem(latest)) return;
    mutation.current = true; sequence.current += 1; setBusy(true); setError(null); setLoading(false);
    try {
      await calendar.remove(item.id, item.revision);
      if (alive.current) { setItems(old => old.filter(value => value.id !== item.id)); setNote(tx.cancelled); }
    } catch (err) { if (alive.current) setError(calendarError(err, tx)); }
    finally { mutation.current = false; if (alive.current) setBusy(false); }
  };
  const drag = useCalendarEntryDrag(items, recoveryBlocked || busy || loading || !available || !accountId || Boolean(editor || planner), item => void cancelEntry(item));
  const drop = (value: CalendarDrag, date: string) => {
    if (recoveryBlocked || busy || loading || !available || !accountId || dialog.current) return;
    if (value.kind === "entry") { const item = items.find((entry) => entry.id === value.id); if (item) void move(item, date); return; }
    const candidate = candidates.find((item) => item.kind === value.kind && item.id === value.id);
    if (candidate) open(date, candidate.source);
  };
  const disabled = recoveryBlocked || busy || loading || !available || !accountId;
  const initialLoading = showInitialSkeleton(loading && initialRead, available || items.length > 0, error);
  return <section data-calendar-workspace className={`cf-calendar ${drag.outside ? "is-cancel-target" : ""}`} aria-label={tx.title}>
    {drag.outside ? <div className="cf-calendar-cancel-cue" role="status" data-calendar-cancel-cue>{tx.dropCancel}</div> : null}
    <header className="cf-calendar-header">
      <div className="cf-calendar-row cf-calendar-actions"><Button data-action="open-calendar-planner" disabled={disabled} onClick={() => setPlanner(true)}>{tx.plan}</Button>
        <Button variant="primary" data-action="add-calendar-entry" disabled={disabled} onClick={() => open(selected)}>{tx.add}</Button></div>
    </header>
    {!accountId ? <p role="status">{tx.login}</p> : null}{loading && !initialLoading ? <p role="status">{tx.loading}</p> : null}
    {error ? <div role="alert"><p>{error}</p><Button data-action="retry-calendar" disabled={busy || loading || !accountId} onClick={() => setAttempt((value) => value + 1)}>{tx.retry}</Button></div> : null}{note ? <p role="status">{note}</p> : null}
    <div className="cf-calendar-layout"><div className="cf-calendar-main">
      <div className="cf-calendar-toolbar"><h3>{dateLabel(anchor, locale, view === "month")}</h3><div className="cf-calendar-row">
        <Button size="sm" disabled={busy} onClick={() => { const next = shiftCalendar(anchor, view, -1); setAnchor(next); setSelected(next); }}>{view === "week" ? tx.previousWeek : tx.previousMonth}</Button>
        <Button size="sm" disabled={busy} onClick={() => { setAnchor(today); setSelected(today); }}>{tx.today}</Button>
        <Button size="sm" disabled={busy} onClick={() => { const next = shiftCalendar(anchor, view, 1); setAnchor(next); setSelected(next); }}>{view === "week" ? tx.nextWeek : tx.nextMonth}</Button>
        <SegmentedControl className="settings-segment-contrast" label={tx.title} value={view} onChange={(value) => { setView(value); setAnchor(selected); }} options={[{ value: "month", label: tx.month }, { value: "week", label: tx.week }]} />
      </div></div>
      {initialLoading ? <FactorySkeleton variant="calendar" /> : <CalendarGrid days={days} selected={selected} today={today} anchor={anchor} items={items} tx={tx} locale={locale} busy={disabled}
        onSelect={setSelected} onOpen={(item) => setEditor({ initial: calendarInput(item), item })} onDrop={drop} onEntryDragStart={drag.start} onEntryDragEnd={drag.finish} />}
    </div><aside className="cf-calendar-sidebar"><Panel><h3>{dateLabel(selected, locale)}</h3>
      {initialLoading ? <FactorySkeleton variant="compact" /> : <>
        <div className="cf-calendar-day-items">{items.filter((item) => item.date === selected).map((item) => <Button key={item.id} disabled={disabled} onClick={() => setEditor({ initial: calendarInput(item), item })}><time>{item.time}</time> {item.title}{item.status !== "planned" ? <Badge>{tx.statuses[item.status]}</Badge> : null}</Button>)}</div>
        {!items.some((item) => item.date === selected) ? <p className="cf-calendar-muted">{tx.emptyDay}</p> : null}
      </>}
      </Panel>
      {accountId ? <CalendarIdeas sources={candidates} tx={tx} busy={disabled} /> : null}
    </aside></div>
    {editor ? <CalendarEditor key={editor.item?.id ?? `${editor.initial.date}:${editor.initial.projectId ?? editor.initial.inspirationId ?? editor.initial.recommendationId ?? "manual"}`}
      {...editor} accountId={accountId!} tx={tx} workerAvailable={worker} productionAvailable={production} onClose={() => setEditor(null)} onSaved={saved}
      onDeleted={(id) => { sequence.current += 1; setLoading(false); setItems((old) => old.filter((item) => item.id !== id)); setEditor(null); }}
      onProject={(item, signal) => openCalendarProject(item, accountId!, signal)} /> : null}
    {planner && accountId ? <CalendarPlanner accountId={accountId} directionReady={Boolean(direction)} startDate={selected} tx={tx} locale={locale}
      onClose={() => setPlanner(false)} onApplied={(added) => { sequence.current += 1; setItems((old) => added.reduce(mergeCalendarItem, old)); setPlanner(false); }} /> : null}
  </section>;
}
