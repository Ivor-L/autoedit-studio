// 项目: every content project as a card (an idea's project, or one started from a sentence or a
// script). Opening a card shows the project page, where the whole flow runs on one page.
import { useEffect, useState } from "react";
import { Button } from "../../components/ui";
import { IconPlus, IconVideo } from "../../components/icons";
import { STAGES, type StageId, type StageState } from "./contentModel";
import { ConfirmDelete, ErrorNote, Modal, PageHead, useHoverVideo } from "./FactoryParts";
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
  const { state, focus, status } = useFactory();
  const [open, setOpen] = useState<{ id: string; from?: "inspiration" } | null>(null);
  const [creating, setCreating] = useState(false);
  // Opened from elsewhere (an idea card, a style, an avatar): show that project, then drop the focus.
  useEffect(() => {
    if (!focus.projectId) return;
    const taken = takeFactoryFocus();
    if (taken.projectId) setOpen({ id: taken.projectId, from: taken.from });
  }, [focus.projectId]);
  const wanted = focus.projectId ? { id: focus.projectId, from: focus.from } : open;
  const project = wanted ? state.projects.find((item) => item.id === wanted.id) : undefined;
  const scriptOf = (item: ContentProject) => state.scripts.find((script) => script.id === item.scriptId);
  if (project && wanted) {
    return (
      <ProjectPage
        key={project.id}
        project={project}
        script={scriptOf(project)}
        tx={tx}
        onBack={() => {
          setOpen(null);
          if (wanted.from === "inspiration") goToPage("inspiration");
        }}
      />
    );
  }
  return (
    <div className="route-scroll">
      <div className="page-frame autoedit-frame-wide">
        <PageHead title={tx.projectsTitle}>
          <Button variant="primary" data-action="new-project" onClick={() => setCreating(true)}>
            <IconPlus size={14} aria-hidden /> {tx.newProject}
          </Button>
        </PageHead>
        <ErrorNote error={status.error} tx={tx} />
        {status.ready && state.projects.length === 0 ? <p className="dest-row-meta cf-empty">{tx.projectsEmpty}</p> : null}
        <div className="cf-project-grid">
          {state.projects.map((item) => (
            <ProjectCard key={item.id} project={item} script={scriptOf(item)} tx={tx} onOpen={() => setOpen({ id: item.id })} />
          ))}
        </div>
      </div>
      {creating ? (
        <NewProjectModal
          tx={tx}
          onClose={() => setCreating(false)}
          onCreate={async (mode, text) => {
            const id = await createProject(mode === "topic" ? { topic: text } : { body: text });
            setCreating(false);
            openProject(id);
          }}
        />
      ) : null}
    </div>
  );
}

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
  return (
    <article className="cf-project-card" data-project={project.id} onMouseEnter={hover.onMouseEnter} onMouseLeave={hover.onMouseLeave}>
      <button type="button" className="cf-project-open" aria-label={title} onClick={onOpen}>
        <span className="cf-project-thumb">
          {video ? (
            <video ref={hover.ref} src={video} poster={progress.thumb ?? undefined} muted loop playsInline preload="metadata" />
          ) : progress.thumb ? (
            <img src={progress.thumb} alt="" loading="lazy" />
          ) : (
            <IconVideo size={20} aria-hidden />
          )}
        </span>
        <span className="cf-project-body">
          <strong className="cf-project-name">{title}</strong>
          <StageDots stages={progress.stages} tx={tx} />
        </span>
      </button>
      <div className="cf-project-corner">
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
