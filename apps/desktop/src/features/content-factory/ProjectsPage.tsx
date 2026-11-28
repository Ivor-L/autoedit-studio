// 项目: every content project as a card (an idea's project, or one started from a sentence or a
// script). Opening a card shows the project page, where the whole flow runs on one page.
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "../../components/ui";
import { IconCircleCheck, IconPencil, IconPerson, IconPlus, IconSparkles, IconVideo } from "../../components/icons";
import { STAGES, type StageId, type StageState } from "./contentModel";
import { ConfirmDelete, ErrorNote, Modal, useHoverVideo } from "./FactoryParts";
import { createProject, openProject } from "./flows";
import { ProjectPage } from "./ProjectPage";
import { useProjectProgress } from "./projectProgress";
import { goToPage } from "./shared";
import { deleteProject, takeFactoryFocus, useFactory, type ContentProject, type ScriptDraft } from "./store";
import { useFactoryText, type FactoryText } from "./text";

type Mode = "topic" | "script";
const MODES: Mode[] = ["topic", "script"];

export function ProjectsPage() {
  const tx = useFactoryText();
  const { state, focus } = useFactory();
  const [open, setOpen] = useState<{ id: string; from?: "inspiration" } | null>(null);
  // Opened from elsewhere (the idea page, a style, an avatar): show that project, then drop the focus.
  useEffect(() => {
    if (!focus.projectId) return;
    const taken = takeFactoryFocus();
    if (taken.projectId) setOpen({ id: taken.projectId, from: taken.from });
  }, [focus.projectId]);
  const wanted = focus.projectId ? { id: focus.projectId, from: focus.from } : open;
  const project = wanted ? state.projects.find((item) => item.id === wanted.id) : undefined;
  // The project list lives on the idea page; this route only shows one project.
  const showList = !project && !focus.projectId;
  useEffect(() => {
    if (showList) goToPage("inspiration");
  }, [showList]);
  if (!project) return null;
  return (
    <ProjectPage
      key={project.id}
      project={project}
      script={state.scripts.find((script) => script.id === project.scriptId)}
      tx={tx}
      onBack={() => {
        setOpen(null);
        goToPage("inspiration");
      }}
    />
  );
}

/** The project cards at the top of the idea page, with 新建项目 at the right of its title. */
export function ProjectsSection({ tx }: { tx: FactoryText }) {
  const { state, status } = useFactory();
  const [creating, setCreating] = useState(false);
  const scriptOf = (item: ContentProject) => state.scripts.find((script) => script.id === item.scriptId);
  return (
    <section className="cf-section" aria-label={tx.projectsTitle} data-section="projects">
      <div className="cf-section-head">
        <h2>{tx.projectsTitle}</h2>
        <Button data-action="new-project" onClick={() => setCreating(true)}>
          <IconPlus size={14} aria-hidden /> {tx.newProject}
        </Button>
      </div>
      <ErrorNote error={status.error} tx={tx} />
      {status.ready && state.projects.length === 0 ? <p className="dest-row-meta">{tx.projectsEmpty}</p> : null}
      <div className="cf-project-row">
        {state.projects.map((item) => (
          <ProjectCard key={item.id} project={item} script={scriptOf(item)} tx={tx} onOpen={() => openProject(item.id, "inspiration")} />
        ))}
      </div>
      {creating ? (
        <NewProjectModal
          tx={tx}
          onClose={() => setCreating(false)}
          onCreate={async (mode, text) => {
            const id = await createProject(mode === "topic" ? { topic: text } : { body: text });
            setCreating(false);
            openProject(id, "inspiration");
          }}
        />
      ) : null}
    </section>
  );
}

const STAGE_ICONS: Record<StageId, ReactNode> = {
  inspiration: <IconSparkles size={26} aria-hidden />,
  script: <IconPencil size={26} aria-hidden />,
  presenter: <IconPerson size={26} aria-hidden />,
  edit: <IconVideo size={26} aria-hidden />,
};

/** Where a project stands: the step at work, else a failed one, else the first not done (all done: null). */
export function currentStage(stages: Record<StageId, StageState>): StageId | null {
  return STAGES.find((stage) => stages[stage] === "running")
    ?? STAGES.find((stage) => stages[stage] === "failed")
    ?? STAGES.find((stage) => stages[stage] !== "done")
    ?? null;
}

/** A project as an idea-style card: its video or thumbnail, else the icon of the step it is at. */
function ProjectCard({ project, script, tx, onOpen }: {
  project: ContentProject;
  script?: ScriptDraft;
  tx: FactoryText;
  onOpen: () => void;
}) {
  const progress = useProjectProgress(project, script);
  const hover = useHoverVideo();
  const video = progress.finalVideo ?? progress.presenterVideo;
  const title = project.title || script?.title || tx.untitled;
  const stage = currentStage(progress.stages);
  const stageText = stage ? `${tx.stages[stage]} · ${tx.states[progress.stages[stage]]}` : tx.states.done;
  return (
    <article className="cf-card cf-idea cf-project-card" data-project={project.id} data-stage={stage ?? "done"} onMouseEnter={hover.onMouseEnter} onMouseLeave={hover.onMouseLeave}>
      <button type="button" className="cf-idea-open" aria-label={title} onClick={onOpen}>
        <span className={`cf-idea-cover ${video ? "is-video" : ""}`}>
          {video ? (
            <video ref={hover.ref} src={video} poster={progress.thumb ?? undefined} muted loop playsInline preload="metadata" />
          ) : progress.thumb ? (
            <img src={progress.thumb} alt="" loading="lazy" />
          ) : (
            <span className={`cf-stage-cover ${stage ? progress.stages[stage] : "done"}`}>
              {stage ? STAGE_ICONS[stage] : <IconCircleCheck size={26} aria-hidden />}
            </span>
          )}
        </span>
        <span className="cf-card-body">
          <strong className="cf-card-title">{title}</strong>
          <span className="cf-meta">{stageText}</span>
          <StageDots stages={progress.stages} tx={tx} />
        </span>
      </button>
      <div className="cf-card-corner">
        <ConfirmDelete tx={tx} compact onConfirm={() => deleteProject(project.id)} />
      </div>
    </article>
  );
}

export function StageDots({ stages, tx }: { stages: Record<StageId, StageState>; tx: FactoryText }) {
  return (
    <span className="cf-dots" role="list">
      {STAGES.map((stage) => (
        <span
          key={stage}
          role="listitem"
          className={`cf-dot ${stages[stage]}`}
          data-stage={stage}
          title={`${tx.stages[stage]} · ${tx.states[stages[stage]]}`}
          aria-label={`${tx.stages[stage]} ${tx.states[stages[stage]]}`}
        />
      ))}
    </span>
  );
}

function NewProjectModal({ tx, onClose, onCreate }: {
  tx: FactoryText;
  onClose: () => void;
  onCreate: (mode: Mode, text: string) => Promise<void>;
}) {
  const [mode, setMode] = useState<Mode>("topic");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const create = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    setError(null);
    try { await onCreate(mode, text.trim()); } catch (err) { setError(err); setBusy(false); }
  };
  return (
    <Modal
      title={tx.newProject}
      tx={tx}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{tx.cancel}</Button>
          <Button variant="primary" disabled={!text.trim() || busy} data-action="create-project" onClick={() => void create()}>
            {tx.create}
          </Button>
        </>
      }
    >
      <div className="cf-toggles" role="radiogroup" aria-label={tx.newProject}>
        {MODES.map((value) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={mode === value}
            className={mode === value ? "selected" : ""}
            data-mode={value}
            onClick={() => setMode(value)}
          >
            {tx.projectModes[value]}
          </button>
        ))}
      </div>
      <textarea
        className="autoedit-input cf-textarea"
        rows={mode === "topic" ? 3 : 10}
        autoFocus
        aria-label={tx.projectModes[mode]}
        placeholder={mode === "topic" ? tx.projectTopicPh : tx.projectScriptPh}
        value={text}
        onChange={(event) => setText(event.currentTarget.value)}
      />
      <ErrorNote error={error} tx={tx} />
    </Modal>
  );
}
