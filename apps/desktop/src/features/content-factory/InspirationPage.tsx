// 灵感: an inline box to add an idea (text, or a link parsed in the background), the idea list
// (manual notes, parsed links, radar results), and the trend radar. Each idea is one project:
// clicking its card opens that project's page; the card shows where the project stands.
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, SegmentedControl } from "../../components/ui";
import { IconClose, IconExternal } from "../../components/icons";
import { SkeletonGrid } from "../autoedit/Skeleton";
import { cloud, type Inspiration } from "./cloud";
import {
  IDEA_TEXT_MIN,
  ideaStatus,
  inspirationSnippet,
  inspirationSource,
  jobState,
  type IdeaStatus,
  type InspirationSource,
} from "./contentModel";
import { ConfirmDelete, ErrorNote, PageHead, openExternal, useHoverVideo } from "./FactoryParts";
import { openInspiration } from "./flows";
import { useProjectProgress } from "./projectProgress";
import { RadarPanel } from "./RadarPanel";
import { URL_PATTERN, usePolled } from "./shared";
import { useFactory, type ContentProject, type ScriptDraft } from "./store";
import { useFactoryText, type FactoryText } from "./text";

type Tab = "list" | "radar";
type SourceFilter = "all" | InspirationSource;
const FILTERS: SourceFilter[] = ["all", "manual", "link", "radar"];
const LINK_POLL_MS = 2000;

/** A pasted link the backend is still parsing into an idea. */
interface PendingLink {
  jobId: string;
  url: string;
  error?: string;
}

export function InspirationPage() {
  const tx = useFactoryText();
  const [tab, setTab] = useState<Tab>("list");
  const [filter, setFilter] = useState<SourceFilter>("all");
  const [actionError, setActionError] = useState<unknown>(null);
  const [pending, setPending] = useState<PendingLink[]>([]);
  const list = usePolled(() => cloud.listInspirations(), 0, "inspirations");
  const factory = useFactory().state;
  const items = (list.data ?? []).filter((item) => filter === "all" || inspirationSource(item) === filter);
  const reload = list.reload;
  const remove = async (id: string) => {
    setActionError(null);
    try {
      await cloud.deleteInspiration(id);
      list.setData((current) => (current ?? []).filter((item) => item.id !== id));
    } catch (error) {
      setActionError(error);
    }
  };
  const settle = useCallback((jobId: string, error?: string) => {
    setPending((current) => (error
      ? current.map((item) => (item.jobId === jobId ? { ...item, error } : item))
      : current.filter((item) => item.jobId !== jobId)));
    if (!error) void reload();
  }, [reload]);
  return (
    <div className="route-scroll">
      <div className="page-frame autoedit-frame-wide">
        <PageHead title={tx.inspirationTitle} />
        <SegmentedControl<Tab>
          value={tab}
          onChange={setTab}
          role="tablist"
          label={tx.inspirationTitle}
          className="autoedit-tabs"
          options={[
            { value: "list", label: tx.tabList },
            { value: "radar", label: tx.tabRadar },
          ]}
        />
        {tab === "list" ? (
          <>
            <IdeaComposer
              tx={tx}
              onText={(item) => {
                list.setData((current) => [item, ...(current ?? []).filter((entry) => entry.id !== item.id)]);
              }}
              onLink={(jobId, url) => setPending((current) => [{ jobId, url }, ...current])}
            />
            <div className="cf-filters" role="radiogroup" aria-label={tx.tabList}>
              {FILTERS.map((value) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={filter === value}
                  className={filter === value ? "selected" : ""}
                  onClick={() => setFilter(value)}
                >
                  {tx.sources[value]}
                </button>
              ))}
            </div>
            <ErrorNote error={list.error ?? actionError} tx={tx} />
            {list.loading ? <SkeletonGrid count={8} gridClass="cf-grid" cardClass="cf-skel-card" /> : null}
            {list.data && items.length === 0 && pending.length === 0 ? <p className="dest-row-meta cf-empty">{tx.empty}</p> : null}
            <div className="cf-grid">
              {pending.map((item) => (
                <PendingLinkCard
                  key={item.jobId}
                  item={item}
                  tx={tx}
                  onSettled={settle}
                  onDismiss={() => setPending((current) => current.filter((entry) => entry.jobId !== item.jobId))}
                />
              ))}
              {items.map((item) => {
                const project = factory.projects.find((entry) => entry.inspirationId === item.id);
                const onDelete = () => void remove(item.id);
                return project ? (
                  <IdeaCardWithProject
                    key={item.id}
                    item={item}
                    tx={tx}
                    onDelete={onDelete}
                    project={project}
                    script={factory.scripts.find((script) => script.id === project.scriptId)}
                  />
                ) : (
                  <IdeaCard key={item.id} item={item} tx={tx} onDelete={onDelete} status="new" />
                );
              })}
            </div>
          </>
        ) : (
          <RadarPanel
            tx={tx}
            onRan={() => {
              setTab("list");
              setFilter("radar");
              void list.reload();
            }}
          />
        )}
      </div>
    </div>
  );
}

/**
 * The add box at the top of the list. A link becomes a background parse (a pending card);
 * text is saved at once. Enter submits, Shift+Enter starts a new line.
 */
export function IdeaComposer({ tx, onText, onLink }: {
  tx: FactoryText;
  onText: (item: Inspiration) => void;
  onLink: (jobId: string, url: string) => void;
}) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  const text = value.trim();
  const isLink = URL_PATTERN.test(text);
  const missing = !text || isLink ? 0 : Math.max(0, IDEA_TEXT_MIN - [...text].length);
  const canSubmit = Boolean(text) && missing === 0 && !busy;
  const submit = async () => {
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      if (isLink) {
        const { jobId } = await cloud.createLinkInspiration(text);
        onLink(jobId, text);
      } else {
        onText(await cloud.createTextInspiration(text));
      }
      if (alive.current) setValue("");
    } catch (err) {
      if (alive.current) setError(err);
    } finally {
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
          {missing > 0 ? <span className="cf-composer-count" aria-live="polite">{tx.ideaNeedsChars(missing)}</span> : null}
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
  onSettled: (jobId: string, error?: string) => void;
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
        if (state === "done") { onSettled(jobId); return; }
        if (state === "failed") { onSettled(jobId, job.error || failedText); return; }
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

function IdeaCardWithProject({ item, project, script, tx, onDelete }: {
  item: Inspiration;
  project: ContentProject;
  script?: ScriptDraft;
  tx: FactoryText;
  onDelete: () => void;
}) {
  const progress = useProjectProgress(project, script);
  return (
    <IdeaCard
      item={item}
      tx={tx}
      onDelete={onDelete}
      status={ideaStatus(progress.stages)}
      video={progress.finalVideo ?? progress.presenterVideo}
      image={progress.thumb}
    />
  );
}

function IdeaCard({ item, tx, onDelete, status, video, image }: {
  item: Inspiration;
  tx: FactoryText;
  onDelete: () => void;
  status: IdeaStatus;
  video?: string | null;
  image?: string | null;
}) {
  const hover = useHoverVideo();
  const source = inspirationSource(item);
  const meta = [item.platform, item.author].filter(Boolean).join(" · ");
  const snippet = inspirationSnippet(item);
  const cover = image ?? item.coverUrl ?? null;
  return (
    <article
      className="cf-card cf-idea"
      data-inspiration={item.id}
      data-status={status}
      onMouseEnter={hover.onMouseEnter}
      onMouseLeave={hover.onMouseLeave}
    >
      <button type="button" className="cf-idea-open" aria-label={item.title || tx.untitled} onClick={() => void openInspiration(item)}>
        {video || cover ? (
          <span className={`cf-idea-cover ${video ? "is-video" : ""}`}>
            {video ? (
              <video ref={hover.ref} src={video} poster={cover ?? undefined} muted loop playsInline preload="metadata" />
            ) : (
              <img src={cover ?? undefined} alt="" loading="lazy" />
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
