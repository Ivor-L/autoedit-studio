import { useEffect, useRef, useState, type ReactNode } from "react";
import { Badge, Button, SegmentedControl } from "../../components/ui";
import type { Inspiration } from "./cloud";
import { discovery, type TopicCandidate } from "./discovery";
import { calendar, type CalendarItem } from "./calendar";
import { buildTopicBoard, type BoardColumn, type TopicBoardCard } from "./topicBoardModel";
import { openProject, openTopicProject, projectForRecommendation, setTopicProjectState } from "./flows";
import { setFactoryFocus, useFactory } from "./store";
import { usePolled } from "./shared";
import { useProfileScope } from "./profileStore";
import { scopeIsCurrent, type ProfileScope } from "./profileScope";
import { useIterationText } from "./iterationText";
import { useFactoryText } from "./text";
import { useFactoryBoardText } from "./factoryBoardText";
import { ErrorNote, Modal } from "./FactoryParts";
import { SourceCardActions } from "./SourceCardActions";
import { SmartEditBoard, SmartEditBoardError, useSmartEditBoardJobs } from "./SmartEditBoard.tsx";
import { buildSmartEditBoard, type SmartEditBoardOptions } from "./smartEditBoard.ts";
import "./iteration.css";

export function TopicBoard({ sources, onOpenSource, onChanged, children, focusSource }: { sources: Inspiration[]; onOpenSource: (source: Inspiration) => void; onChanged: () => void; children?: ReactNode; focusSource?: { id: string; sequence: number } }) {
  const tx = useIterationText(), common = useFactoryText(), board = useFactoryBoardText(), { state } = useFactory(), scope = useProfileScope();
  const boardRoot = useRef<HTMLElement>(null);
  const [filter, setFilter] = useState<SmartEditBoardOptions["filter"]>("all");
  const edits = useSmartEditBoardJobs(scope);
  const focusedCapture = useRef("");
  const dragging = useRef<{ key: string; scope: ProfileScope } | null>(null);
  const [inspected, setInspected] = useState<TopicBoardCard | null>(null);
  const [error, setError] = useState<unknown>(null), [busy, setBusy] = useState(false), locked = useRef(false), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { dragging.current = null; setInspected(null); setError(null); setBusy(false); }, [scope.epoch]);
  const library = usePolled<TopicCandidate[]>(async signal => {
    const result: TopicCandidate[] = []; let cursor: string | undefined;
    for (let page = 0; page < 25; page++) {
      signal.throwIfAborted(); const next = await discovery.topicLibrary("saved", cursor); result.push(...next.items);
      if (!next.nextCursor || next.nextCursor === cursor) break; cursor = next.nextCursor;
    }
    return result;
  }, 0, "topic-board:saved");
  const schedule = usePolled<CalendarItem[]>(async signal => {
    const from = new Date(); from.setDate(from.getDate() - 30);
    const to = new Date(); to.setDate(to.getDate() + 60);
    return (await calendar.list(from.toISOString().slice(0, 10), to.toISOString().slice(0, 10), signal)).items;
  }, 0, "topic-board:calendar");
  // Factory Works (including recordings), sources, candidates and calendar are the creator lane.
  // Only independently owned engine cuts enter the edit lane; every project link still wins.
  const factoryCards = buildTopicBoard({ projects: state.projects, scripts: state.scripts, sources, candidates: library.data ?? [], calendar: schedule.data ?? [] }, scope)
    .filter(card => !card.archived);
  const cards = filter === "edit" ? [] : factoryCards;
  const editCards = buildSmartEditBoard(edits.jobs, state.projects, scope, { filter, search: "", archived: false });
  useEffect(() => {
    if (!focusSource || !scopeIsCurrent(scope)) return;
    const token = JSON.stringify([scope.epoch, focusSource.id, focusSource.sequence]);
    if (focusedCapture.current === token) return;
    const card = factoryCards.find(card => card.source?.id === focusSource.id || card.project?.reference?.inspirationId === focusSource.id);
    if (!card) return;
    if (filter === "edit") { setFilter("all"); return; }
    const nodes = boardRoot.current?.querySelectorAll<HTMLElement>("[data-topic-card]");
    const node = Array.from(nodes ?? []).find(node => node.dataset.topicCard === card?.key);
    if (!node) return;
    focusedCapture.current = token;
    node.scrollIntoView({ block: "nearest", behavior: "auto" });
    node.querySelector<HTMLButtonElement>("[data-action=open-topic-card]")?.focus({ preventScroll: true });
    // A deliberate capture reveals its source once; later filter changes stay local.
  }, [focusSource, scope, filter, factoryCards]);
  const open = (card: TopicBoardCard) => {
    if (!scopeIsCurrent(scope)) return;
    if (card.project) openProject(card.project.id, "inspiration");
    else if (card.source) onOpenSource(card.source);
    else if (card.candidate) setInspected(card);
    else if (card.calendar) { setFactoryFocus({ calendarEntryId: card.calendar.id }); onChanged(); }
  };
  // Explicit creation arms the existing one-shot writing handoff; inspection stays inert.
  const create = async (card: TopicBoardCard) => {
    if (locked.current || !scopeIsCurrent(scope) || !card.candidate) return;
    locked.current = true; setBusy(true); setError(null);
    try {
      const id = await projectForRecommendation(card.candidate.brief);
      if (!alive.current || !scopeIsCurrent(scope)) return;
      const feedback = await discovery.feedback(card.candidate.id, "selected");
      if (!alive.current || !scopeIsCurrent(scope)) return;
      if (feedback?.item?.id !== card.candidate.id || feedback.item.feedback !== "selected") throw new Error(tx.invalidSelection);
      setInspected(null); onChanged(); openTopicProject(id);
    } catch (err) { if (alive.current && scopeIsCurrent(scope)) setError(err); }
    finally { locked.current = false; if (alive.current && scopeIsCurrent(scope)) setBusy(false); }
  };
  const complete = async (card: TopicBoardCard, done: boolean) => {
    if (locked.current || !scopeIsCurrent(scope) || !card.project) return;
    locked.current = true; setBusy(true); setError(null);
    try { await setTopicProjectState(card.project.id, { manualStatus: done ? "done" : undefined }); }
    catch (err) { if (alive.current && scopeIsCurrent(scope)) setError(err); }
    finally { locked.current = false; if (alive.current && scopeIsCurrent(scope)) setBusy(false); }
  };
  return <section ref={boardRoot} data-topic-board aria-label={common.projectsTitle}>
    <div className="iteration-board-filter"><SegmentedControl value={filter} onChange={setFilter} label={board.filter}
      options={[{ value: "all", label: tx.all }, { value: "avatar", label: tx.avatar }, { value: "edit", label: tx.smartEdit }]} /></div>
    {filter !== "avatar" ? edits.error ? <SmartEditBoardError reload={edits.reload} />
      : edits.loading ? <p className="iteration-status" role="status" data-smart-edit-board-loading>{common.loadingContent}</p> : null : null}
    <ErrorNote error={error || library.error || schedule.error} tx={common} />
    {library.error || schedule.error ? <Button size="sm" onClick={() => { void library.reload(); void schedule.reload(); }}>{tx.retry}</Button> : null}
    <div className="iteration-board">{(["todo", "doing", "done"] as BoardColumn[]).map(column => <section key={column} className="iteration-column" data-board-column={column}
      onDragOver={event => { if (column === "done" && dragging.current && scopeIsCurrent(dragging.current.scope)) { event.preventDefault(); event.dataTransfer.dropEffect = "move"; } }}
      onDrop={event => {
        const active = dragging.current; dragging.current = null;
        if (column !== "done" || !active || !scopeIsCurrent(active.scope) || !scopeIsCurrent(scope)
          || event.dataTransfer.getData("application/x-nexcut-topic") !== active.key) return;
        const card = cards.find(card => card.key === active.key && card.project);
        if (!card) return;
        event.preventDefault(); void complete(card, true);
      }}>
      <h2 className="iteration-column-heading">{tx[column]} <Badge>{cards.filter(c => c.column === column).length + editCards.filter(c => c.column === column).length}</Badge></h2>
      {column === "todo" && filter !== "edit" ? children : null}
      {cards.filter(c => c.column === column).map(card => {
        const title = card.title || common.untitled;
        const stageLabel = !card.project && card.source?.breakdownStatus ? tx[card.source.breakdownStatus] : board.stage(card.stage, card.stageStatus);
        const brief = card.project?.topicBrief || card.candidate?.brief || card.calendar?.topicBrief || card.source?.topicBrief;
        return <article key={card.key} className="iteration-topic" data-topic-card={card.key} data-source-status={!card.project ? card.source?.breakdownStatus : undefined} draggable={!!card.project}
          onDragStart={event => {
            if (!card.project || busy || !scopeIsCurrent(scope)) { event.preventDefault(); return; }
            dragging.current = { key: card.key, scope };
            event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("application/x-nexcut-topic", card.key);
          }} onDragEnd={() => { dragging.current = null; }}>
          <Button variant="ghost" className="iteration-topic-open" data-action="open-topic-card"
          type="button" aria-label={`${board.open(title)} · ${stageLabel}`} title={title} onClick={() => open(card)}>
          <span className="iteration-topic-title">{title}</span>
          {card.angle ? <span className="iteration-topic-angle">{card.angle}</span> : null}
          <span className="iteration-topic-meta">
            {brief?.series ? <Badge>{brief.series}</Badge> : null}{brief?.sensitive ? <Badge>{tx.sensitive}</Badge> : null}
            {brief?.expiresAt ? <span className="iteration-status">{tx.expires}: {brief.expiresAt.slice(0, 10)}</span> : null}
          </span>
          {card.similar ? <span className="iteration-status">{tx.similar}: {card.similar}</span> : null}
          <span className="iteration-topic-meta" data-board-stage={card.stage} data-stage-status={card.stageStatus}><Badge tone={card.failed ? "error" : "neutral"}>{stageLabel}</Badge></span>
          </Button>
          {!card.project && card.source?.breakdownError ? <p className="iteration-status" data-source-error>{card.source.breakdownError}</p> : null}
          {!card.project && card.source?.breakdownStatus ? <SourceCardActions source={card.source} onChanged={onChanged} /> : null}
          {card.project && (card.column !== "done" || card.project.manualStatus === "done") ? <div className="iteration-topic-actions">
            <Button size="sm" disabled={busy} data-action={card.project.manualStatus === "done" ? "move-back-topic" : "complete-topic"}
              onClick={() => void complete(card, card.project?.manualStatus !== "done")}>{card.project.manualStatus === "done" ? board.moveBack : board.complete}</Button>
          </div> : null}
        </article>;
      })}
      {editCards.filter(card => card.column === column).map(card => <SmartEditBoard key={card.key} card={card} />)}
      {!cards.some(c => c.column === column) && !editCards.some(c => c.column === column) ? <p className="iteration-status iteration-column-empty">{tx.empty}</p> : null}
    </section>)}</div>
    {inspected?.candidate ? <Modal title={inspected.title} tx={common} onClose={() => setInspected(null)} footer={<><Button onClick={() => setInspected(null)}>{common.close}</Button><Button variant="primary" disabled={busy} onClick={() => void create(inspected)}>{board.create}</Button></>}>
      <ErrorNote error={error} tx={common} />
      <p>{inspected.angle}</p><p>{inspected.candidate.brief.reason}</p><ul>{inspected.candidate.brief.outline.map((line, i) => <li key={i}>{line}</li>)}</ul>
      {inspected.candidate.brief.missingEvidence.length ? <ul>{inspected.candidate.brief.missingEvidence.map((line, i) => <li key={i}>{line}</li>)}</ul> : null}
    </Modal> : null}
  </section>;
}
