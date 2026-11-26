// Manual input is a project immediately. Radar sources stay read-before-use inside the radar tab.
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "../../components/ui";
import { IconClose, IconExternal } from "../../components/icons";
import { SkeletonGrid } from "../autoedit/Skeleton";
import { cloud, type Inspiration } from "./cloud";
import {
  ideaStatus,
  inspirationSnippet,
  inspirationSource,
  jobState,
  type IdeaStatus,
} from "./contentModel";
import { ConfirmDelete, ErrorNote, openExternal, useHoverVideo } from "./FactoryParts";
import { deleteContentProject, openInspiration, openProject, projectForInspiration, projectForRecommendation } from "./flows";
import { forgetIdeaMedia, useIdeaMedia } from "./ideaMedia";
import { InspirationDetail } from "./InspirationDetail";
import { ProjectsSection, type ProjectEntry } from "./ProjectsPage";
import { useProjectProgress } from "./projectProgress";
import { RadarPanel } from "./RadarPanel";
import { matchesRadarTarget, type RadarTarget } from "./radarModel";
import { URL_PATTERN, usePolled } from "./shared";
import { useFactory, type ContentProject, type ScriptDraft } from "./store";
import { useFactoryText, type FactoryText } from "./text";
import { discovery, type TopicBrief } from "./discovery";
import { DiscoveryWorkspace } from "./DiscoveryWorkspace";
import { takeFactoryFocus } from "./store";

type Tab = "projects" | "recommendations" | "calendar" | "radar";
const LINK_POLL_MS = 2000;

/** A pasted link the backend is still parsing into an idea. */
interface PendingLink {
  jobId: string;
  url: string;
  error?: string;
}

export function InspirationPage() {
  const tx = useFactoryText();
  const [tab, setTab] = useState<Tab>("projects");
  const [radarTarget, setRadarTarget] = useState<RadarTarget | null>(null);
  const [actionError, setActionError] = useState<unknown>(null);
  const [pending, setPending] = useState<PendingLink[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const list = usePolled(() => cloud.listInspirations(), 0, "inspirations");
  const { state: factory, focus } = useFactory();
  const [calendarEntryId, setCalendarEntryId] = useState<string | null>(null);
  useEffect(() => {
    if (focus.calendarEntryId) {
      const value = takeFactoryFocus();
      setCalendarEntryId(value.calendarEntryId ?? null); setTab("calendar");
    }
  }, [focus.calendarEntryId]);
  const items = (list.data ?? []).filter((item) => inspirationSource(item) === "radar" && (!radarTarget || matchesRadarTarget(item, radarTarget)));
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const remove = async (id: string) => {
    setActionError(null);
    try {
      await cloud.deleteInspiration(id);
      forgetIdeaMedia(id);
      if (!alive.current) return;
      if (openId === id) setOpenId(null);
      list.setData((current) => (current ?? []).filter((item) => item.id !== id));
    } catch (error) { if (alive.current) setActionError(error); }
  };
  const openManual = async (item: Inspiration) => {
    setActionError(null);
    try { await openInspiration(item); } catch (error) { if (alive.current) setActionError(error); }
  };
  const removeProject = async ({ project, source }: ProjectEntry) => {
    if (project) await deleteContentProject(project, source);
    else if (source) { await cloud.deleteInspiration(source.id); forgetIdeaMedia(source.id); }
    if (source && inspirationSource(source) !== "radar" && alive.current) {
      list.setData((current) => (current ?? []).filter((item) => item.id !== source.id));
    }
  };
  const settle = useCallback(async (jobId: string, error?: string, inspirationIds: string[] = []) => {
    if (error) {
      setPending((current) => current.map((item) => item.jobId === jobId ? { ...item, error } : item));
      return;
    }
    const sources = await cloud.listInspirations();
    const parsed = sources.filter((item) => inspirationIds.includes(item.id));
    if (!parsed.length) throw new Error(tx.linkFailed);
    await Promise.all(parsed.map(projectForInspiration));
    if (!alive.current) return;
    list.setData(sources);
    setPending((current) => current.filter((item) => item.jobId !== jobId));
  }, [list.setData, tx.linkFailed]);
  const createRecommended = async (brief: TopicBrief) => {
    const projectId = await projectForRecommendation(brief);
    try { await discovery.feedback(brief.recommendationId, "selected"); }
    catch (error) { if (alive.current) setActionError(error); }
    openProject(projectId, "inspiration");
  };
  const opened = openId ? (list.data ?? []).find((item) => item.id === openId) : undefined;
  if (opened) {
    return (
      <div className="route-scroll">
        <div className="page-frame autoedit-frame-wide">
          <ErrorNote error={actionError} tx={tx} />
          <InspirationDetail
            item={opened}
            tx={tx}
            hasProject={factory.projects.some((entry) => entry.inspirationId === opened.id)}
            onBack={() => setOpenId(null)}
            onUse={() => void openManual(opened)}
            onDelete={() => void remove(opened.id)}
          />
        </div>
      </div>
    );
  }
  return (
    <div className="route-scroll">
      <div className="page-frame autoedit-frame-wide">
        <DiscoveryWorkspace view={tab} onViewChange={setTab} onOpenRadar={() => setTab("radar")} calendarEntryId={calendarEntryId}
          onCreateTopic={createRecommended} existingTopics={factory.projects.map((project) => ({ title: project.title, angle: project.topicBrief?.angle || "" }))}>
        {tab === "projects" ? <>
          <IdeaComposer tx={tx}
            onText={async (item) => {
              list.setData((current) => [item, ...(current ?? []).filter((entry) => entry.id !== item.id)]);
              await projectForInspiration(item);
            }}
            onLink={(jobId, url) => setPending((current) => [{ jobId, url }, ...current])} />
          <ErrorNote error={list.error ?? actionError} tx={tx} />
          {list.loading ? <SkeletonGrid count={8} gridClass="cf-grid" cardClass="cf-skel-card" /> : null}
          <ProjectsSection tx={tx} sources={list.data ?? []} pending={list.loading || pending.length > 0}
            onOpenSource={(item) => void openManual(item)} onDelete={removeProject}>
            {pending.map((item) => <PendingLinkCard key={item.jobId} item={item} tx={tx} onSettled={settle}
              onDismiss={() => setPending((current) => current.filter((entry) => entry.jobId !== item.jobId))} />)}
          </ProjectsSection>
        </> : <>
          <RadarPanel tx={tx} items={list.data ?? []}
            onShow={(target) => setRadarTarget(target)}
            onRan={() => { setRadarTarget(null); void list.reload(); }} />
          <section className="cf-section" aria-label={tx.radarResults} data-radar-results>
            <div className="cf-section-head"><h2>{radarTarget ? tx.radarShowing(radarTarget.label) : tx.radarResults}</h2>
              {radarTarget ? <Button size="sm" data-action="clear-radar-filter" onClick={() => setRadarTarget(null)}>{tx.radarClearFilter}</Button> : null}
            </div>
            <ErrorNote error={list.error ?? actionError} tx={tx} />
            {list.data && !items.length ? <p className="dest-row-meta">{tx.empty}</p> : null}
            <div className="cf-grid">
              {items.map((item) => {
                const project = factory.projects.find((entry) => entry.inspirationId === item.id);
                const props = { item, tx, onDelete: () => void remove(item.id), onOpen: () => setOpenId(item.id) };
                return project ? <IdeaCardWithProject key={item.id} {...props} project={project} script={factory.scripts.find((script) => script.id === project.scriptId)} />
                  : <IdeaCard key={item.id} {...props} status="new" />;
              })}
            </div>
          </section>
        </>}
        </DiscoveryWorkspace>

      </div>
    </div>
  );
}

/**
 * The add box at the top of the list. A link becomes a background parse (a pending card);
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
  const locked = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  const text = value.trim();
  const isLink = URL_PATTERN.test(text);
  const canSubmit = Boolean(text) && !busy;
  const submit = async () => {
    if (!canSubmit || locked.current) return;
    locked.current = true;
    setBusy(true);
    setError(null);
    try {
      if (isLink) {
        const { jobId } = await cloud.createLinkInspiration(text);
        onLink(jobId, text);
      } else {
        await onText(await cloud.createTextInspiration(text));
      }
      if (alive.current) setValue("");
    } catch (err) {
      if (alive.current) setError(err);
    } finally {
      locked.current = false;
      if (alive.current) setBusy(false);
    }
  };
  return (
    <div className="cf-composer">
      <div className="cf-composer-box">
        <textarea
          className="cf-composer-input"
          rows={2}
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
          <Button variant="primary" disabled={!canSubmit} data-action="add-idea" onClick={() => void submit()}>
            {busy ? tx.submitting : tx.inspirationAdd}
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
    let timer = 0;
    const poll = async () => {
      try {
        const job = await cloud.linkJob(jobId);
        if (stopped) return;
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
  const snippet = inspirationSnippet(item);
  const saved = useIdeaMedia(item);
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
          <span className={`cf-status ${statusTone(status)}`} data-idea-status={status}>{tx.ideaStatuses[status]}</span>
        </span>
      </button>
      <div className="cf-card-corner">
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
