import { useEffect, useMemo, useRef, useState } from "react";
import { Badge, Button, Panel, SegmentedControl } from "../../components/ui";
import { calendar, calendarInput, type CalendarInput, type CalendarItem } from "./calendar";
import { calendarDays, canMoveCalendarItem, dateLabel, defaultCalendarInput, localDate, mergeCalendarItem, shiftCalendar, type CalendarDrag, type CalendarView } from "./calendarModel";
import { calendarError, useCalendarText } from "./calendarText";
import { CalendarEditor } from "./CalendarEditor";
import { calendarRecoveryEditor, readCalendarMutation, type CalendarMutation } from "./calendarRecovery";
import { CalendarGrid } from "./CalendarGrid";
import { CalendarIdeas, calendarTopics } from "./CalendarIdeas";
import { CalendarPlanner } from "./CalendarPlanner";
import { cloud, type Inspiration } from "./cloud";
import type { ContentDirection, TopicCandidate } from "./discovery";
import { openCalendarProject } from "./calendarProjects";
import "./calendar.css";

type Props = { accountId: string | null; direction: ContentDirection | null; entryId?: string | null };
export function CalendarWorkspace(props: Props) { return <AccountCalendar key={props.accountId ?? "signed-out"} {...props} />; }
function AccountCalendar({ accountId, direction, entryId }: Props) {
  const { tx, locale } = useCalendarText();
  const today = localDate();
  const [anchor, setAnchor] = useState(today), [selected, setSelected] = useState(today), [view, setView] = useState<CalendarView>("month");
  const days = useMemo(() => calendarDays(anchor, view), [anchor, view]);
  const from = days[0], to = days[days.length - 1];
  const [items, setItems] = useState<CalendarItem[]>([]), [ideas, setIdeas] = useState<Inspiration[]>([]), [topics, setTopics] = useState<TopicCandidate[]>([]);
  const [production, setProduction] = useState(false);
  const [worker, setWorker] = useState(false), [loading, setLoading] = useState(Boolean(accountId)), [available, setAvailable] = useState(false);
  const [error, setError] = useState<string | null>(null), [poolError, setPoolError] = useState<string | null>(null), [note, setNote] = useState<string | null>(null);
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
    setPoolError(null);
    void cloud.listInspirations().then((value) => { if (!cancelled) setIdeas(value); })
      .catch(() => { if (!cancelled) setPoolError(labels.current.poolError); });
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
      finally { reading = false; if (!cancelled && at === sequence.current) setLoading(false); }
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
  const drop = (value: CalendarDrag, date: string) => {
    if (value.kind === "entry") { const item = items.find((entry) => entry.id === value.id); if (item) void move(item, date); return; }
    if (value.kind === "topic") {
      const topic = topics.find((item) => item.id === value.id);
      if (topic) open(date, { recommendationId: topic.id, title: topic.brief.title, platform: topic.brief.platform });
    } else {
      const idea = ideas.find((item) => item.id === value.id);
      if (idea) open(date, { inspirationId: idea.id, title: idea.title || idea.body.slice(0, 100), platform: idea.platform || direction?.platform || "抖音" });
    }
  };
  const disabled = recoveryBlocked || busy || loading || !available || !accountId;
  return <section data-calendar-workspace className="cf-calendar">
    <header className="cf-calendar-header"><div><h2>{tx.title}</h2><p className="cf-calendar-muted">{tx.subtitle}</p></div>
      <div className="cf-calendar-row"><Button data-action="refresh-calendar" disabled={busy || !accountId} onClick={() => setAttempt((value) => value + 1)}>{tx.refresh}</Button>
        <Button data-action="open-calendar-planner" disabled={disabled} onClick={() => setPlanner(true)}>{tx.plan}</Button>
        <Button variant="primary" data-action="add-calendar-entry" disabled={disabled} onClick={() => open(selected)}>{tx.add}</Button></div>
    </header>
    {!accountId ? <p role="status">{tx.login}</p> : null}{loading ? <p role="status">{tx.loading}</p> : null}
    {error ? <p role="alert">{error}</p> : null}{note ? <p role="status">{note}</p> : null}
    {available && !worker ? <p className="cf-calendar-muted" role="status">{tx.workerOff}</p> : null}
    <div className="cf-calendar-layout"><div className="cf-calendar-main">
      <div className="cf-calendar-toolbar"><h3>{dateLabel(anchor, locale, view === "month")}</h3><div className="cf-calendar-row">
        <Button size="sm" disabled={busy} onClick={() => { const next = shiftCalendar(anchor, view, -1); setAnchor(next); setSelected(next); }}>{tx.previous}</Button>
        <Button size="sm" disabled={busy} onClick={() => { setAnchor(today); setSelected(today); }}>{tx.today}</Button>
        <Button size="sm" disabled={busy} onClick={() => { const next = shiftCalendar(anchor, view, 1); setAnchor(next); setSelected(next); }}>{tx.next}</Button>
        <SegmentedControl label={tx.title} value={view} onChange={(value) => { setView(value); setAnchor(selected); }} options={[{ value: "month", label: tx.month }, { value: "week", label: tx.week }]} />
      </div></div>
      <CalendarGrid days={days} selected={selected} today={today} anchor={anchor} items={items} tx={tx} locale={locale} busy={disabled}
        onSelect={setSelected} onOpen={(item) => setEditor({ initial: calendarInput(item), item })} onDrop={drop} />
      <p className="cf-calendar-muted">{tx.timezoneHint}</p>
    </div><aside className="cf-calendar-sidebar"><Panel><h3>{dateLabel(selected, locale)}</h3>
      <div className="cf-calendar-day-items">{items.filter((item) => item.date === selected).map((item) => <Button key={item.id} disabled={disabled} onClick={() => setEditor({ initial: calendarInput(item), item })}><time>{item.time}</time> {item.title}<Badge>{tx.statuses[item.status]}</Badge></Button>)}</div>
      {!items.some((item) => item.date === selected) ? <p className="cf-calendar-muted">{tx.emptyDay}</p> : null}
      <Button data-action="add-selected-calendar" disabled={disabled} onClick={() => open(selected)}>{tx.add}</Button></Panel>
      {poolError ? <p role="status">{poolError}</p> : null}
      {accountId ? <CalendarIdeas ideas={ideas} topics={topics} entries={items} tx={tx} busy={disabled} onAdd={(source) => open(selected, source)} onIdea={(idea) => setIdeas((old) => [idea, ...old.filter((item) => item.id !== idea.id)])} /> : null}
    </aside></div>
    {editor ? <CalendarEditor key={editor.item?.id ?? `${editor.initial.date}:${editor.initial.inspirationId ?? editor.initial.recommendationId ?? "manual"}`}
      {...editor} accountId={accountId!} tx={tx} workerAvailable={worker} productionAvailable={production} onClose={() => setEditor(null)} onSaved={saved}
      onDeleted={(id) => { sequence.current += 1; setLoading(false); setItems((old) => old.filter((item) => item.id !== id)); setEditor(null); }}
      onProject={(item, signal) => openCalendarProject(item, accountId!, signal)} /> : null}
    {planner && accountId ? <CalendarPlanner accountId={accountId} directionReady={Boolean(direction)} startDate={selected} tx={tx} locale={locale}
      onClose={() => setPlanner(false)} onApplied={(added) => { sequence.current += 1; setItems((old) => added.reduce(mergeCalendarItem, old)); setPlanner(false); }} /> : null}
  </section>;
}
