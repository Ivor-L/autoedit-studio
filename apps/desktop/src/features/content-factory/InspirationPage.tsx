// Sources are board entries first. Only deliberate topic selection creates a project.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button, Input, Select, Textarea } from "../../components/ui";
import { IconArrowUp, IconClose, IconExternal } from "../../components/icons";
import { FactorySkeleton } from "./FactorySkeleton";
import { SourceMeta } from "./SourceMeta";
import { sourceResults, type SourceSort } from "./sourceMetrics";
import { cloud, type Inspiration } from "./cloud";
import {
  ideaStatus,
  inspirationSnippet,
  inspirationSource,
  jobState,
  type IdeaStatus,
} from "./contentModel";
import { ConfirmDelete, ErrorNote, openExternal, useHoverVideo } from "./FactoryParts";
import { openInspiration, openProject, openTopicProject, projectForRecommendation } from "./flows";
import { forgetIdeaMedia, useIdeaMedia } from "./ideaMedia";
import { InspirationDetail } from "./InspirationDetail";
import { useProjectProgress } from "./projectProgress";
import { breakdownClient } from "./breakdown";
import { matchesRadarTarget, type RadarTarget } from "./radarModel";
import { usePolled } from "./shared";
import { useFactory, type ContentProject, type ScriptDraft } from "./store";
import { useFactoryText, type FactoryText } from "./text";
import { discovery, type TopicBrief } from "./discovery";
import { TopicBoardWorkspace as DiscoveryWorkspace } from "./TopicBoardWorkspace";
import { TopicBoard } from "./TopicBoard";
import { classifyIterationInput } from "./iterationInput";
import { belongsToProfile, profileScope, scopeIsCurrent } from "./profileScope";
import { useProfileScope } from "./profileStore";
import { useIterationText } from "./iterationText";
import { takeFactoryFocus } from "./store";

import { LOCAL_TRANSCRIPT_EVENT } from "./localTranscription";
import { recentWorkTopics } from "./recentTopics";


type Tab = "projects" | "recommendations" | "calendar" | "radar";
const LINK_POLL_MS = 2000;

/** A pasted link the backend is still parsing into an idea. */
interface PendingLink {
  jobId: string;
  url: string;
  error?: string;
}

export function InspirationPage() {
  const tx = useFactoryText(), scope = useProfileScope();
  const surface = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = surface.current, dock = root?.querySelector<HTMLElement>(".cf-library-dock");
    if (!root || !dock) return;
    const measure = () => root.style.setProperty("--library-dock-height", `${dock.getBoundingClientRect().height}px`);
    measure();
    const observer = new ResizeObserver(measure); observer.observe(dock);
    return () => { observer.disconnect(); root.style.removeProperty("--library-dock-height"); };
  });
  const [tab, setTab] = useState<Tab>("projects");
  const [radarTarget, setRadarTarget] = useState<RadarTarget | null>(null);
  const [sourceSearch, setSourceSearch] = useState("");
  const [sourceOrder, setSourceOrder] = useState<SourceSort>("recent");
  const [actionError, setActionError] = useState<unknown>(null);
  const [pending, setPending] = useState<PendingLink[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const listRoute = useRef<HTMLDivElement>(null), listScroll = useRef(0);
  useLayoutEffect(() => { if (!openId && listRoute.current) listRoute.current.scrollTop = listScroll.current; }, [openId]);
  const [polling, setPolling] = useState(true);
  useEffect(() => { setPolling(true); const timer = setTimeout(() => setPolling(false), 300000); return () => clearTimeout(timer); }, [scope.epoch]);
  const list = usePolled<Inspiration[]>((signal, publish) => cloud.listInspirations(undefined, { signal, onPage: publish }), polling ? 4000 : 0, "inspirations");
  useEffect(() => { const refresh = () => { void list.reload(); }; window.addEventListener(LOCAL_TRANSCRIPT_EVENT, refresh); return () => window.removeEventListener(LOCAL_TRANSCRIPT_EVENT, refresh); }, [list.reload]);
  const { state: factory, focus, status: factoryStatus } = useFactory();
  const [calendarEntryId, setCalendarEntryId] = useState<string | null>(null);
  useEffect(() => {
    if (focus.calendarEntryId) {
      const value = takeFactoryFocus();
      setCalendarEntryId(value.calendarEntryId ?? null); setTab("calendar");
    }
  }, [focus.calendarEntryId]);
  const items = sourceResults((list.data ?? []).filter((item) => belongsToProfile(item, scope) && inspirationSource(item) === "radar" && (!radarTarget || matchesRadarTarget(item, radarTarget))), sourceSearch, sourceOrder);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const remove = async (id: string) => {
    const owner = profileScope();
    setActionError(null);
    try {
      await cloud.deleteInspiration(id);
      forgetIdeaMedia(id);
      if (!alive.current || !scopeIsCurrent(owner)) return;
      if (openId === id) setOpenId(null);
      list.setData((current) => (current ?? []).filter((item) => item.id !== id));
    } catch (error) { if (alive.current && scopeIsCurrent(owner)) setActionError(error); }
  };
  const openManual = async (item: Inspiration) => {
    setActionError(null);
    try { await openInspiration(item); } catch (error) { if (alive.current) setActionError(error); }
  };
  const settle = useCallback(async (jobId: string, error?: string, inspirationIds: string[] = []) => {
    if (error) {
      setPending((current) => current.map((item) => item.jobId === jobId ? { ...item, error } : item));
      return;
    }
    const owner = profileScope(), sources = await cloud.listInspirations();
    if (!sources.some(item => inspirationIds.includes(item.id))) throw new Error(tx.linkFailed);
    if (!alive.current || !scopeIsCurrent(owner)) return;
    list.setData(sources);
    setPending(current => current.filter(item => item.jobId !== jobId));
  }, [list.setData, tx.linkFailed]);
  const createRecommended = async (brief: TopicBrief) => {
    const owner = profileScope();
    const projectId = await projectForRecommendation(brief);
    try { await discovery.feedback(brief.recommendationId, "selected"); }
    catch (error) { if (alive.current) setActionError(error); }
    if (scopeIsCurrent(owner) && alive.current) openTopicProject(projectId);
  };
  const hasProjects = factory.projects.some(project => belongsToProfile(project, scope)) || Boolean(list.data?.some((item) => inspirationSource(item) !== "radar"));
  const opened = openId ? (list.data ?? []).find((item) => item.id === openId) : undefined;
  if (opened) {
    return (
      <div className="route-scroll">
        <div className="page-frame autoedit-frame-wide">
          <ErrorNote error={actionError} tx={tx} />
          <InspirationDetail
            item={opened}
            tx={tx}
            hasProject={factory.projects.some((entry) => entry.inspirationId === opened.id && belongsToProfile(entry, scope))}
            onBack={() => setOpenId(null)}
            onUse={() => { const project = factory.projects.find(p => p.inspirationId === opened.id && belongsToProfile(p, scope)); if (project) openProject(project.id, "inspiration"); else void openManual(opened); }}
            onChanged={value => list.setData(current => (current ?? []).map(item => item.id === value.id ? value : item))}
            onSaved={value => list.setData(current => [value, ...(current ?? []).filter(item => item.id !== value.id)])}
            onDelete={() => void remove(opened.id)}
          />
        </div>
      </div>
    );
  }
  return (
    <div ref={surface} className="cf-library-surface">
    <div ref={listRoute} className="route-scroll cf-library-scroll">
      <div className="page-frame autoedit-frame-wide">
        <DiscoveryWorkspace view={tab} onViewChange={setTab} onOpenRadar={() => setTab("radar")} calendarEntryId={calendarEntryId}
          onCreateTopic={createRecommended} existingTopics={recentWorkTopics(factory.projects, factory.scripts)}>
        {tab === "projects" ? <>
          <ErrorNote error={list.error ?? actionError} tx={tx} />
          {list.error ? <Button size="sm" data-action="retry-inspirations" onClick={() => void list.reload()}>{tx.retry}</Button> : null}
          {!hasProjects && !factoryStatus.error && !list.error && (list.loading || !factoryStatus.ready) ? <FactorySkeleton variant="grid" count={3} /> : null}
          <TopicBoard sources={list.data ?? []} onOpenSource={item => setOpenId(item.id)} onChanged={() => void list.reload()}>
            {pending.map(item => <PendingLinkCard key={item.jobId} item={item} tx={tx} onSettled={settle}
              onDismiss={() => setPending(current => current.filter(entry => entry.jobId !== item.jobId))} />)}
          </TopicBoard>
        </> : <>
          <RadarRunButton tx={tx} onRan={() => { setRadarTarget(null); void list.reload(); }} />
          <section className="cf-section" aria-label={radarTarget ? tx.radarShowing(radarTarget.label) : tx.radarResults} data-radar-results>
            {radarTarget ? <div className="cf-section-head"><Button size="sm" data-action="clear-radar-filter" onClick={() => setRadarTarget(null)}>{tx.radarClearFilter}</Button></div> : null}
            <div className="cf-source-controls">
              <Input aria-label={tx.sourceSearch} data-source-search placeholder={tx.sourceSearchPlaceholder} value={sourceSearch} onChange={(event) => setSourceSearch(event.currentTarget.value)} />
              <Select aria-label={tx.sourceOrder} data-source-order value={sourceOrder} onChange={(event) => setSourceOrder(event.currentTarget.value as SourceSort)}>
                {(["recent", "published", "likes", "collects"] as const).map((key) => <option key={key} value={key}>{tx.sourceOrders[key]}</option>)}
              </Select>
            </div>
            <ErrorNote error={list.error ?? actionError} tx={tx} />
            {list.error ? <Button size="sm" data-action="retry-inspirations" onClick={() => void list.reload()}>{tx.retry}</Button> : null}
            {list.loading && !list.data && !list.error ? <FactorySkeleton variant="grid" count={3} /> : null}
            {list.data && !items.length ? <p className="dest-row-meta">{sourceSearch.trim() ? tx.noSourceMatches : tx.empty}</p> : null}
            <div className="cf-grid">
              {items.map((item) => {
                const project = factory.projects.find((entry) => entry.inspirationId === item.id && belongsToProfile(entry, scope));
                const props = { item, tx, onDelete: () => void remove(item.id), onOpen: () => { listScroll.current = listRoute.current?.scrollTop ?? 0; setOpenId(item.id); } };
                return project ? <IdeaCardWithProject key={item.id} {...props} project={project} script={factory.scripts.find((script) => script.id === project.scriptId)} />
                  : <IdeaCard key={item.id} {...props} status="new" />;
              })}
            </div>
          </section>
        </>}
        </DiscoveryWorkspace>
      </div>
    </div>
    {tab === "projects" ? <div className="cf-library-dock">
          <IdeaComposer tx={tx}
            onText={async (item) => {
              list.setData((current) => [item, ...(current ?? []).filter((entry) => entry.id !== item.id)]);

            }}
            onLink={(jobId, url) => setPending((current) => [{ jobId, url }, ...current])} />
    </div> : null}
    </div>
  );
}

/**
 * The text/link add bar in the library footer. A link becomes a background parse (a pending card);
 * text of any length is saved at once. Enter submits, Shift+Enter starts a new line.
 */
export function IdeaComposer({ tx, onText, onLink }: {
  tx: FactoryText;
  onText: (item: Inspiration) => Promise<void>;
  onLink: (jobId: string, url: string) => void;
}) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const composerBox = useRef<HTMLDivElement>(null);
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  useEffect(() => {
    const keyboard = (event: KeyboardEvent) => { if (event.key === "Tab") setKeyboardFocus(true); };
    const pointer = () => setKeyboardFocus(false);
    window.addEventListener("keydown", keyboard); window.addEventListener("pointerdown", pointer);
    return () => { window.removeEventListener("keydown", keyboard); window.removeEventListener("pointerdown", pointer); };
  }, []);
  const resize = () => {
    const node = composerBox.current?.querySelector("textarea");
    if (!node) return;
    const style = getComputedStyle(node);
    const limit = parseFloat(style.lineHeight) * 7 + parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
    node.style.height = "0px";
    const height = node.scrollHeight;
    node.style.height = `${Math.min(height, limit)}px`;
    node.style.overflowY = height > limit ? "auto" : "hidden";
  };
  useLayoutEffect(resize, [value]);
  useLayoutEffect(() => {
    const node = composerBox.current?.querySelector("textarea");
    if (!node) return;
    let width = node.clientWidth, frame = 0;
    const observer = new ResizeObserver(() => {
      if (node.clientWidth === width) return;
      width = node.clientWidth;
      cancelAnimationFrame(frame); frame = requestAnimationFrame(resize);
    });
    observer.observe(node);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, []);
  const locked = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  const text = value.trim();
  const parsed = classifyIterationInput(text);
  const isLink = parsed.kind === "link";
  const canSubmit = Boolean(text) && text.length <= 20000 && !busy;
  const submit = async () => {
    if (!canSubmit || locked.current) return;
    locked.current = true;
    setBusy(true);
    setError(null);
    const owner = profileScope();
    try {
      if (isLink) {
        const result = await cloud.createLinkInspiration(parsed.text);
        if (alive.current && scopeIsCurrent(owner)) {
          if (result.jobId) onLink(result.jobId, parsed.text);
          else if (result.inspiration) await onText(result.inspiration);
          else throw new Error(tx.linkFailed);
        }
      } else {
        const item = await cloud.createTextInspiration(text);
        if (alive.current && scopeIsCurrent(owner)) await onText(item);
      }
      if (alive.current && scopeIsCurrent(owner)) setValue("");
    } catch (err) {
      if (alive.current && scopeIsCurrent(owner)) setError(err);
    } finally {
      locked.current = false;
      if (alive.current && scopeIsCurrent(owner)) setBusy(false);
    }
  };
  return (
    <div className="cf-composer">
      <div ref={composerBox} className="cf-composer-box" data-keyboard-focus={keyboardFocus || undefined}>
        <Textarea
          className="cf-composer-input"
          rows={1}
          aria-label={tx.newInspiration}
          placeholder={tx.inspirationInputPh}
          value={value}
          disabled={busy}
          onChange={(event) => setValue(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              void submit();
            }
          }}
        />
        <div className="cf-composer-foot">
          <Button variant="primary" disabled={!canSubmit} data-action="add-idea" aria-label={busy ? tx.submitting : tx.inspirationAdd}
            title={busy ? tx.submitting : tx.inspirationAdd} aria-busy={busy} onClick={() => void submit()}>
            <IconArrowUp size={18} aria-hidden />
          </Button>
        </div>
      </div>
      <ErrorNote error={error} tx={tx} />
    </div>
  );
}

function PendingLinkCard({ item, tx, onSettled, onDismiss }: {
  item: PendingLink;
  tx: FactoryText;
  onSettled: (jobId: string, error?: string, inspirationIds?: string[]) => Promise<void>;
  onDismiss: () => void;
}) {
  const { jobId, error } = item;
  const failedText = tx.linkFailed;
  useEffect(() => {
    if (error) return undefined;
    let stopped = false;
    const owner = profileScope(), until = Date.now() + 300000;
    let timer = 0;
    const poll = async () => {
      if (stopped || !scopeIsCurrent(owner)) return;
      if (Date.now() >= until) { await onSettled(jobId, failedText); return; }
      try {
        const job = await cloud.linkJob(jobId);
        if (stopped || !scopeIsCurrent(owner)) return;
        const state = jobState(job.status);
        if (state === "done") { await onSettled(jobId, undefined, job.inspirationIds); return; }
        if (state === "failed") { await onSettled(jobId, job.error || failedText); return; }
      } catch {
        // A failed poll (network hiccup) just waits for the next one.
      }
      if (!stopped) timer = window.setTimeout(() => void poll(), LINK_POLL_MS);
    };
    timer = window.setTimeout(() => void poll(), LINK_POLL_MS);
    return () => { stopped = true; window.clearTimeout(timer); };
  }, [jobId, error, onSettled, failedText]);
  return (
    <article className={`cf-card cf-idea cf-idea-pending ${error ? "failed" : ""}`} data-link-job={jobId} aria-busy={!error}>
      <span className="cf-card-body">
        <span className={`cf-status ${error ? "failed" : "running"}`}>{error ? tx.linkFailed : tx.linkParsing}</span>
        <span className="cf-snippet cf-link-text">{item.url}</span>
        {error ? <span className="cf-note" role="alert">{error}</span> : null}
      </span>
      {error ? (
        <div className="cf-card-corner cf-visible">
          <button type="button" className="autoedit-icon-btn" aria-label={tx.close} onClick={onDismiss}>
            <IconClose size={14} aria-hidden />
          </button>
        </div>
      ) : null}
    </article>
  );
}

function IdeaCardWithProject({ item, project, script, tx, onDelete, onOpen }: {
  item: Inspiration;
  project: ContentProject;
  script?: ScriptDraft;
  tx: FactoryText;
  onDelete: () => void;
  onOpen: () => void;
}) {
  const progress = useProjectProgress(project, script);
  return (
    <IdeaCard
      item={item}
      tx={tx}
      onDelete={onDelete}
      onOpen={onOpen}
      status={ideaStatus(progress.stages)}
      video={progress.finalVideo ?? progress.presenterVideo}
      image={progress.thumb}
    />
  );
}

function IdeaCard({ item, tx, onDelete, onOpen, status, video, image }: {
  item: Inspiration;
  tx: FactoryText;
  onDelete: () => void;
  /** Opens the idea's detail; nothing is created until it is chosen there. */
  onOpen: () => void;
  status: IdeaStatus;
  video?: string | null;
  image?: string | null;
}) {
  const hover = useHoverVideo();
  const source = inspirationSource(item);
  const meta = [item.platform, item.author].filter(Boolean).join(" · ");
  const snippet = item.breakdown?.oneLiner || inspirationSnippet({ ...item, analysis: undefined });
  const saved = useIdeaMedia(item);
  const it = useIterationText();
  const [breaking, setBreaking] = useState(false), [breakError, setBreakError] = useState<unknown>(null);
  const breakLock = useRef(false);
  const startBreakdown = async () => {
    if (breakLock.current) return;
    const owner = profileScope(); breakLock.current = true; setBreaking(true); setBreakError(null);
    try { await breakdownClient.start(item.id); if (scopeIsCurrent(owner)) onOpen(); }
    catch (error) { if (scopeIsCurrent(owner)) setBreakError(error); }
    finally { breakLock.current = false; if (scopeIsCurrent(owner)) setBreaking(false); }
  };
  const cover = image ?? saved.cover;
  return (
    <article
      className="cf-card cf-idea"
      data-inspiration={item.id}
      data-status={status}
      onMouseEnter={hover.onMouseEnter}
      onMouseLeave={hover.onMouseLeave}
    >
      <button type="button" className="cf-idea-open" aria-label={item.title || tx.untitled} onClick={onOpen}>
        {video || cover ? (
          <span className={`cf-idea-cover ${video ? "is-video" : ""}`}>
            {video ? (
              <video ref={hover.ref} src={video} poster={cover ?? undefined} muted loop playsInline preload="metadata" />
            ) : (
              <img src={cover ?? undefined} onError={() => saved.onError("cover", cover)} alt="" loading="lazy" />
            )}
          </span>
        ) : null}
        <span className="cf-card-body">
          <span className="cf-card-tags">
            <span className="autoedit-chip">{tx.sources[source]}</span>
            {meta ? <span className="cf-meta">{meta}</span> : null}
          </span>
          <strong className="cf-card-title">{item.title || tx.untitled}</strong>
          {snippet ? <span className="cf-snippet">{snippet}</span> : null}
          <SourceMeta item={item} tx={tx} />
          <span className={`cf-status ${statusTone(status)}`} data-idea-status={status}>{tx.ideaStatuses[status]}</span>
        </span>
      </button>
      <ErrorNote error={breakError} tx={tx} />
      <div className="cf-card-corner">
        {source === "radar" && item.breakdownStatus !== "ready" ? <Button size="sm" disabled={breaking || ["fetching", "transcribing", "analyzing"].includes(item.breakdownStatus || "")} onClick={() => void startBreakdown()}>{it.breakdown}</Button> : null}
        {item.sourceUrl ? (
          <button type="button" className="autoedit-icon-btn" aria-label={tx.openSource} title={tx.openSource} onClick={() => openExternal(item.sourceUrl)}>
            <IconExternal size={14} aria-hidden />
          </button>
        ) : null}
        <ConfirmDelete tx={tx} compact onConfirm={onDelete} />
      </div>
    </article>
  );
}

function statusTone(status: IdeaStatus): "done" | "running" | "failed" | "idle" {
  if (status === "finished" || status.endsWith("Ready")) return "done";
  if (status.endsWith("Failed")) return "failed";
  if (status === "new") return "idle";
  return "running";
}

function RadarRunButton({ tx, onRan }: { tx: FactoryText; onRan: () => void }) {
  const it = useIterationText(), [quote, setQuote] = useState<Awaited<ReturnType<typeof cloud.planRadarRun>> | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState<unknown>(null);
  const lock = useRef(false), owner = useRef(profileScope());
  const run = async () => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError(null);
    try {
      if (!quote) { const result = await cloud.planRadarRun(); if (scopeIsCurrent(owner.current)) setQuote(result); }
      else { await cloud.runRadar(); if (scopeIsCurrent(owner.current)) { setQuote(null); onRan(); } }
    } catch (err) { if (scopeIsCurrent(owner.current)) setError(err); }
    finally { lock.current = false; if (scopeIsCurrent(owner.current)) setBusy(false); }
  };
  return <div className="iteration-board-controls"><Button disabled={busy} onClick={() => void run()}>{quote ? `${it.execute} · ${quote.credits} ${it.cost}` : tx.radarResults}</Button>{quote ? <Button onClick={() => setQuote(null)}>{tx.cancel}</Button> : null}<ErrorNote error={error} tx={tx} /></div>;
}
