// The 成片 card's settings: the shared smart-edit options as one summary line (修改 expands
// them), re-editing with changed options, and the 数字人好了自动剪辑 switch.
import { useState } from "react";
import { Button, SettingsToggle } from "../../components/ui";
import { EditOptions, type useEditChoices } from "../autoedit/EditOptions";
import { useAutoeditText } from "../autoedit/text";
import { ErrorNote } from "./FactoryParts";
import { sendProjectToEdit } from "./flows";
import type { ProjectProgress } from "./projectProgress";
import { patchProject, type ContentProject } from "./store";
import type { FactoryText } from "./text";

export function EditStageSettings({ project, progress, edit, tx }: {
  project: ContentProject;
  progress: ProjectProgress;
  edit: ReturnType<typeof useEditChoices>;
  tx: FactoryText;
}) {
  const atx = useAutoeditText();
  const [changing, setChanging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const autoEdit = project.autoEdit !== false;
  // Defaults are usually right: show one line and keep the card short until the user asks.
  const summary = !changing;
  const { choices, current } = edit;
  const editRunning = progress.stages.edit === "running";
  const presenterVideo = progress.presenterVideo;
  const recut = async () => {
    if (!presenterVideo || busy) return;
    setBusy(true); setError(null);
    try {
      await sendProjectToEdit(project.id, presenterVideo, project.title || project.id, { ...choices });
      setChanging(false);
    } catch (value) { setError(value); }
    finally { setBusy(false); }
  };
  const line = [current?.title, atx.trims[choices.trim], atx.sources[choices.materials],
    choices.hook !== "none" ? atx.hooks[choices.hook] : null, atx.outputModes[choices.output]]
    .filter(Boolean).join(" · ");
  return <div className="cf-edit-settings">
    {summary ? <div className="cf-settings-summary" data-edit-summary>
      <span>{line}</span>
      <Button size="sm" variant="ghost" data-action="change-edit-settings" onClick={() => setChanging(true)}>{tx.editSettings}</Button>
    </div> : <EditOptions state={edit} tx={atx} compact />}
    {changing ? <div className="cf-step-actions">
      {project.editJobId ? <Button size="sm" variant="primary" data-action="recut" disabled={busy || editRunning || !presenterVideo} onClick={() => void recut()}>
        {busy ? tx.sendingToEdit : tx.recut}
      </Button> : null}
      <Button size="sm" variant="ghost" data-action="done-edit-settings" onClick={() => setChanging(false)}>{tx.doneSettings}</Button>
    </div> : null}
    <div className="cf-switch-row">
      <span>{tx.autoEdit}</span>
      <SettingsToggle checked={autoEdit} label={tx.autoEdit} onChange={() => patchProject(project.id, { autoEdit: !autoEdit })} />
    </div>
    <ErrorNote error={error} tx={tx} />
  </div>;
}
