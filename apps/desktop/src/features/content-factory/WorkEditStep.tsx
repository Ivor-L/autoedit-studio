import { useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "../../lib/api";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/ui";
import { EditOptions, type useEditChoices } from "../autoedit/EditOptions";
import { useAutoeditText } from "../autoedit/text";
import { downloadJob, engineUrl, openJianying } from "../autoedit/engine";
import { useCreatorAccount } from "../creator/useCreatorAccount";
import { useConfiguredQuote, quotedLabel } from "../creator/useConfiguredQuote";
import { editWorkRecording } from "./WorkMedia";
import { sendProjectToEdit } from "./flows";
import { patchProject, type ContentProject } from "./store";
import { ErrorNote } from "./FactoryParts";
import { useWorkText } from "./workText";
import type { FactoryText } from "./text";
import type { ProjectProgress } from "./projectProgress";
import { WorkReferenceEditPrefill } from "./WorkReferenceEditPrefill";
import { recordWorkStep } from "./WorkModel";
import { WorkStageLayout } from "./WorkStageLayout";
import { WorkVideoOutput } from "./WorkVideoOutput";

export function WorkEditStep({ project, edit, progress, tx, actions }: { project: ContentProject; edit: ReturnType<typeof useEditChoices>; progress: ProjectProgress; tx: FactoryText; actions?: ReactNode }) {
  const wtx = useWorkText(), atx = useAutoeditText(), { i18n } = useTranslation(), accountId = useCreatorAccount();
  const [busy, setBusy] = useState(false), [error, setError] = useState<unknown>(null);
  const scope = useRef({ id: project.id, accountId, alive: true }), locked = useRef(false);
  scope.current = { id: project.id, accountId, alive: true };
  useEffect(() => () => { scope.current.alive = false; }, []);
  const quote = useConfiguredQuote("/api/jobs/quote", project.recordedVideo || progress.presenterVideo ? { durationSeconds: project.durationSeconds ?? 60, trim: edit.choices.trim, output: edit.choices.output } : null);
  const handingOff = project.autoEdit !== false && progress.stages.presenter === "done" && Boolean(project.editChoices) && !project.editJobId && !project.editHandoffError;
  const pending = progress.stages.edit === "running" || handingOff;
  const failure = !busy ? project.editHandoffError || (progress.stages.edit === "failed" ? progress.edit?.error || tx.states.failed : undefined) : undefined;
  const submit = async () => {
    if (locked.current || !accountId || !quote.quote || quote.quote.sufficient === false || !edit.choices.preset) return;
    locked.current = true; setBusy(true); setError(null);
    const id = project.id, captured = accountId, current = () => scope.current.alive && scope.current.id === id && scope.current.accountId === captured;
    try {
      const account = await api.nexcutAccountStatus();
      if (!current() || !account.loggedIn || account.user?.id !== captured) return;
      if (project.recordedVideo) await editWorkRecording(id, edit.choices, captured, current);
      else if (progress.presenterVideo) await sendProjectToEdit(id, progress.presenterVideo, project.title, edit.choices, current);
      if (current()) { patchProject(id, { editSkipped: false }); recordWorkStep(id, "edit", "running", wtx.edit); }
    } catch (value) { if (current()) setError(value); }
    finally { locked.current = false; if (current()) setBusy(false); }
  };
  return <div className="work-edit"><WorkStageLayout form={<>
    <WorkReferenceEditPrefill project={project} edit={edit} />
    <EditOptions state={edit} tx={atx} compact />
    <div className="work-consent-card"><p>{wtx.editingConsent}</p>{!quote.quote ? <small>{wtx.quoteMissing}</small> : null}
      <Button variant="primary" data-action="work-start-edit" disabled={busy || pending || !accountId || !edit.choices.preset || !quote.quote || quote.quote.sufficient === false}
        onClick={() => void submit()}>{quotedLabel(project.recordedVideo ? wtx.transcribe : wtx.edit, quote.quote, i18n.language)}</Button>
    </div>

    <ErrorNote error={error} tx={tx} />
    </>} actions={actions} output={<>
    <WorkVideoOutput seed={`${project.id}:edit:${project.editJobId ?? "idle"}`} pending={busy || pending}
      mediaSrc={engineUrl(progress.finalVideo)} poster={progress.thumb} label={handingOff ? tx.preparingEdit : progress.edit?.stage || tx.editingCut}
      failure={failure} tx={tx} />
    {project.editJobId && progress.stages.edit === "done" ? <div className="work-actions"><Button onClick={() => void downloadJob(project.editJobId!).catch(setError)}>{tx.download}</Button>
      <Button disabled={!progress.edit?.drafts.length} onClick={() => void openJianying(project.editJobId!).catch(setError)}>{tx.openJianying}</Button></div> : null}
    </>} />
  </div>;
}
