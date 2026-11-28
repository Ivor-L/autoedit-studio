// One project grid below the inline composer. Manual sources are projects, not a second library.
import { useEffect, useState, type ReactNode } from "react";
import { IconPlus, IconCircleCheck, IconExternal, IconPencil, IconPerson, IconSparkles, IconVideo } from "../../components/icons";
import { Button } from "../../components/ui";
import type { Inspiration } from "./cloud";
import { STAGES, inspirationSource, type StageId, type StageState } from "./contentModel";
import { ConfirmDelete, ErrorNote, openExternal, useHoverVideo } from "./FactoryParts";
import { FactorySkeleton, showInitialSkeleton } from "./FactorySkeleton";
import { openProject } from "./flows";
import { useIdeaMedia } from "./ideaMedia";
import { ProjectPage } from "./ProjectPage";
import { useProjectProgress } from "./projectProgress";
import { goToPage } from "./shared";
import { takeFactoryFocus, useFactory, type ContentProject, type ScriptDraft } from "./store";
import { useFactoryText, type FactoryText } from "./text";

export function ProjectsPage() {
  const tx = useFactoryText();
  const { state, focus, status } = useFactory();
  const [open, setOpen] = useState<{ id: string; from?: "inspiration" } | null>(null);
  useEffect(() => {
    if (!focus.projectId) return;
    const taken = takeFactoryFocus();
    if (taken.projectId) setOpen({ id: taken.projectId, from: taken.from });
  }, [focus.projectId]);
  const wanted = focus.projectId ? { id: focus.projectId, from: focus.from } : open;
  const project = wanted ? state.projects.find((item) => item.id === wanted.id) : undefined;
  const showList = !project && !focus.projectId && (status.ready || Boolean(status.error));
  useEffect(() => { if (showList) goToPage("inspiration"); }, [showList]);
  if (!project) return showInitialSkeleton(!status.ready, false, status.error)
    ? <div className="route-scroll"><div className="page-frame autoedit-frame-wide"><FactorySkeleton variant="detail" /></div></div> : null;
  return <ProjectPage key={project.id} project={project} script={state.scripts.find((script) => script.id === project.scriptId)} tx={tx}
    onBack={() => { setOpen(null); goToPage("inspiration"); }} />;
}

export type ProjectEntry = { project?: ContentProject; source?: Inspiration };

/** Keep every local project; show unlinked historical manual sources once in the same grid. */
export function projectEntries(projects: ContentProject[], sources: Inspiration[]): ProjectEntry[] {
  const linked = new Set(projects.map((project) => project.inspirationId).filter(Boolean));
  const byId = new Map(sources.map((item) => [item.id, item]));
  return [
    ...projects.map((project) => ({ project, source: project.inspirationId ? byId.get(project.inspirationId) : undefined })),
    ...sources.filter((item) => inspirationSource(item) !== "radar" && !linked.has(item.id)).map((source) => ({ source })),
  ];
}

export function ProjectsSection({ tx, sources = [], children, pending = false, onAdd, onOpenSource, onDelete }: {
  onAdd?: () => void;
  tx: FactoryText;
  sources?: Inspiration[];
  children?: ReactNode;
  pending?: boolean;
  onOpenSource: (source: Inspiration) => void;
  onDelete: (entry: ProjectEntry) => Promise<void>;
}) {
  const { state, status } = useFactory();
  const entries = projectEntries(state.projects, sources);
  return <section className="cf-section" aria-label={tx.projectsTitle} data-section="projects">
    <ErrorNote error={status.error} tx={tx} />
    {!onAdd && status.ready && !entries.length && !pending ? <p className="dest-row-meta">{tx.projectsEmpty}</p> : null}
    <div className="cf-grid cf-project-grid" data-project-grid>
      {onAdd ? <article className="cf-card cf-project-add" data-add-project-card>
        <Button variant="ghost" className="cf-project-add-button" data-action="focus-project-input" onClick={onAdd}>
          <IconPlus size={28} aria-hidden /><span>{tx.addProject}</span>
        </Button>
      </article> : null}
      {children}
      {entries.map((entry) => <ProjectCard key={entry.project ? `project:${entry.project.id}` : `source:${entry.source!.id}`}
        entry={entry} script={state.scripts.find((script) => script.id === entry.project?.scriptId)} tx={tx}
        onOpen={() => entry.project ? openProject(entry.project.id, "inspiration") : onOpenSource(entry.source!)}
        onDelete={() => onDelete(entry)} />)}
    </div>
  </section>;
}

const STAGE_ICONS: Record<StageId, ReactNode> = {
  inspiration: <IconSparkles size={26} aria-hidden />,
  script: <IconPencil size={26} aria-hidden />,
  presenter: <IconPerson size={26} aria-hidden />,
  edit: <IconVideo size={26} aria-hidden />,
};

export function currentStage(stages: Record<StageId, StageState>): StageId | null {
  return STAGES.find((stage) => stages[stage] === "running")
    ?? STAGES.find((stage) => stages[stage] === "failed")
    ?? STAGES.find((stage) => stages[stage] !== "done") ?? null;
}

function ProjectCard({ entry, script, tx, onOpen, onDelete }: {
  entry: ProjectEntry; script?: ScriptDraft; tx: FactoryText; onOpen: () => void; onDelete: () => Promise<void>;
}) {
  const { project, source } = entry;
  const placeholder: ContentProject = { id: `source-${source?.id}`, title: source?.title || "", inspirationId: source?.id, createdAt: source?.createdAt || "" };
  const progress = useProjectProgress(project ?? placeholder, script);
  const media = useIdeaMedia(source ?? { id: project!.id });
  const hover = useHoverVideo();
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const video = progress.finalVideo ?? progress.presenterVideo;
  const cover = progress.thumb ?? media.cover;
  const title = project?.title || source?.title || script?.title || tx.untitled;
  const stage = currentStage(progress.stages);
  const stageText = stage ? `${tx.stages[stage]} · ${tx.states[progress.stages[stage]]}` : tx.states.done;
  const remove = async () => {
    if (removing) return;
    setRemoving(true); setError(null);
    try { await onDelete(); } catch (err) { setError(err); setRemoving(false); }
  };
  return <article className="cf-card cf-idea cf-project-card" data-project={project?.id}
    data-inspiration={source?.id ?? project?.inspirationId} data-stage={stage ?? "done"}
    onMouseEnter={hover.onMouseEnter} onMouseLeave={hover.onMouseLeave}>
    <button type="button" className="cf-idea-open" aria-label={title} disabled={removing} onClick={onOpen}>
      <span className={`cf-idea-cover ${video ? "is-video" : ""}`}>
        {video ? <video ref={hover.ref} src={video} poster={cover ?? undefined} muted loop playsInline preload="metadata" />
          : cover ? <img src={cover} onError={() => media.onError("cover", cover)} alt="" loading="lazy" />
          : <span className={`cf-stage-cover ${stage ? progress.stages[stage] : "done"}`}>
            {stage ? STAGE_ICONS[stage] : <IconCircleCheck size={26} aria-hidden />}
          </span>}
      </span>
      <span className="cf-card-body">
        <strong className="cf-card-title">{title}</strong>
        <span className="cf-meta">{stageText}</span>
        <StageDots stages={progress.stages} tx={tx} />
      </span>
    </button>
    <ErrorNote error={error} tx={tx} />
    <div className="cf-card-corner">
      {source?.sourceUrl ? <button type="button" className="autoedit-icon-btn" aria-label={tx.openSource} title={tx.openSource} onClick={() => openExternal(source.sourceUrl)}>
        <IconExternal size={14} aria-hidden />
      </button> : null}
      <ConfirmDelete tx={tx} compact disabled={removing} onConfirm={() => void remove()} />
    </div>
  </article>;
}

export function StageDots({ stages, tx }: { stages: Record<StageId, StageState>; tx: FactoryText }) {
  return <span className="cf-dots" role="list">{STAGES.map((stage) => <span key={stage} role="listitem" className={`cf-dot ${stages[stage]}`}
    data-stage={stage} title={`${tx.stages[stage]} · ${tx.states[stages[stage]]}`} aria-label={`${tx.stages[stage]} ${tx.states[stages[stage]]}`} />)}</span>;
}
