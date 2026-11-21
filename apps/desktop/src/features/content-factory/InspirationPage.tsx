// 灵感: the idea list (manual notes, parsed links, radar results) and the trend radar.
// Each idea is one project: clicking its card opens that project's page.
import { useEffect, useRef, useState } from "react";
import { Button, SegmentedControl } from "../../components/ui";
import { IconExternal, IconPlus } from "../../components/icons";
import { SkeletonGrid } from "../autoedit/Skeleton";
import { cloud, type Inspiration } from "./cloud";
import { inspirationSnippet, inspirationSource, jobState, pipelineStages, type InspirationSource } from "./contentModel";
import { ConfirmDelete, ErrorNote, Modal, PageHead, openExternal } from "./FactoryParts";
import { openInspiration } from "./flows";
import { StageDots } from "./ProjectsPage";
import { RadarPanel } from "./RadarPanel";
import { URL_PATTERN, usePolled } from "./shared";
import { useFactory, type ContentProject, type ScriptDraft } from "./store";
import { useFactoryText, type FactoryText } from "./text";

type Tab = "list" | "radar";
type SourceFilter = "all" | InspirationSource;
const FILTERS: SourceFilter[] = ["all", "manual", "link", "radar"];
const LINK_POLL_MS = 2000;

export function InspirationPage() {
  const tx = useFactoryText();
  const [tab, setTab] = useState<Tab>("list");
  const [filter, setFilter] = useState<SourceFilter>("all");
  const [adding, setAdding] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);
  const list = usePolled(() => cloud.listInspirations(), 0, "inspirations");
  const factory = useFactory().state;
  const items = (list.data ?? []).filter((item) => filter === "all" || inspirationSource(item) === filter);
  const remove = async (id: string) => {
    setActionError(null);
    try {
      await cloud.deleteInspiration(id);
      list.setData((current) => (current ?? []).filter((item) => item.id !== id));
    } catch (error) {
      setActionError(error);
    }
  };
  return (
    <div className="route-scroll">
      <div className="page-frame autoedit-frame-wide">
        <PageHead title={tx.inspirationTitle}>
          {tab === "list" ? (
            <Button variant="primary" onClick={() => setAdding(true)}>
              <IconPlus size={14} aria-hidden /> {tx.newInspiration}
            </Button>
          ) : null}
        </PageHead>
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
            {list.data && items.length === 0 ? <p className="dest-row-meta cf-empty">{tx.empty}</p> : null}
            <div className="cf-grid">
              {items.map((item) => (
                <InspirationCard
                  key={item.id}
                  item={item}
                  project={factory.projects.find((project) => project.inspirationId === item.id)}
                  scripts={factory.scripts}
                  tx={tx}
                  onDelete={() => void remove(item.id)}
                />
              ))}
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
      {adding ? (
        <NewInspirationModal
          tx={tx}
          onClose={() => setAdding(false)}
          onCreated={() => {
            setAdding(false);
            void list.reload();
          }}
        />
      ) : null}
    </div>
  );
}

function InspirationCard({ item, project, scripts, tx, onDelete }: {
  item: Inspiration;
  project?: ContentProject;
  scripts: readonly ScriptDraft[];
  tx: FactoryText;
  onDelete: () => void;
}) {
  const source = inspirationSource(item);
  const meta = [item.platform, item.author].filter(Boolean).join(" · ");
  const snippet = inspirationSnippet(item);
  const stages = project
    ? pipelineStages({
      project,
      script: scripts.find((script) => script.id === project.scriptId),
      presenterStatus: project.presenterStatus,
      editStatus: project.editStatus,
    })
    : null;
  return (
    <article className="cf-card cf-idea" data-inspiration={item.id}>
      <button type="button" className="cf-idea-open" aria-label={item.title || tx.untitled} onClick={() => void openInspiration(item)}>
        {item.coverUrl ? (
          <span className="cf-idea-cover">
            <img src={item.coverUrl} alt="" loading="lazy" />
          </span>
        ) : null}
        <span className="cf-card-body">
          <span className="cf-card-tags">
            <span className="autoedit-chip">{tx.sources[source]}</span>
            {meta ? <span className="cf-meta">{meta}</span> : null}
          </span>
          <strong className="cf-card-title">{item.title || tx.untitled}</strong>
          {snippet ? <span className="cf-snippet">{snippet}</span> : null}
          {stages ? <StageDots stages={stages} tx={tx} /> : null}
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

/** One textarea: a link is parsed by the backend (polled until done), anything else is saved as text. */
export function NewInspirationModal({ tx, onClose, onCreated }: { tx: FactoryText; onClose: () => void; onCreated: () => void }) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const open = useRef(true);
  useEffect(() => () => { open.current = false; }, []);
  const submit = async () => {
    const text = value.trim();
    if (!text) return;
    setError(null);
    try {
      if (URL_PATTERN.test(text)) {
        setBusy(tx.linkParsing);
        const { jobId } = await cloud.createLinkInspiration(text);
        for (;;) {
          await new Promise((resolve) => setTimeout(resolve, LINK_POLL_MS));
          if (!open.current) return;
          const job = await cloud.linkJob(jobId);
          const state = jobState(job.status);
          if (state === "done") break;
          if (state === "failed") throw new Error(job.error || tx.linkFailed);
        }
      } else {
        setBusy(tx.submitting);
        await cloud.createTextInspiration(text);
      }
      if (open.current) onCreated();
    } catch (err) {
      if (open.current) setError(err);
    } finally {
      if (open.current) setBusy(null);
    }
  };
  return (
    <Modal
      title={tx.newInspiration}
      tx={tx}
      onClose={onClose}
      footer={
        <>
          {busy ? <span className="dest-row-meta autoedit-dialog-note" aria-live="polite">{busy}</span> : null}
          <Button onClick={onClose}>{tx.cancel}</Button>
          <Button variant="primary" disabled={!value.trim() || busy !== null} onClick={() => void submit()}>
            {tx.inspirationAdd}
          </Button>
        </>
      }
    >
      <textarea
        className="autoedit-input cf-textarea"
        rows={6}
        autoFocus
        aria-label={tx.newInspiration}
        placeholder={tx.inspirationInputPh}
        value={value}
        disabled={busy !== null}
        onChange={(event) => setValue(event.currentTarget.value)}
      />
      <ErrorNote error={error} tx={tx} />
    </Modal>
  );
}
