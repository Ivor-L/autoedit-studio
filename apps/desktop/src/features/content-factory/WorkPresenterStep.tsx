import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button, Field, Input, SegmentedControl, Select, SettingsToggle } from "../../components/ui";
import { api } from "../../lib/api";
import { useCreatorAccount } from "../creator/useCreatorAccount";
import { localVideoDuration, useConfiguredQuote, quotedLabel } from "../creator/useConfiguredQuote";
import { type EditChoices } from "../autoedit/EditOptions";
import { engineUrl } from "../autoedit/engine";
import { cloud } from "./cloud";
import { recordPresenterJob } from "./flows";
import { currentFactory, patchProject, setLastAvatar, type ContentProject, type ScriptDraft } from "./store";
import { idempotencyKey, usePolled } from "./shared";
import { ErrorNote } from "./FactoryParts";
import { recordWorkStep } from "./WorkModel";
import { uploadWorkRecording } from "./WorkMedia";
import { useWorkText } from "./workText";
import { RecordingTranscriptionCard } from "./RecordingTranscriptionCard";
import type { FactoryText } from "./text";
import { WorkStageLayout } from "./WorkStageLayout";
import { useWorkEditorText } from "./workEditorText";

export function WorkPresenterStep({ project, script, choices, tx, actions }: { project: ContentProject; script?: ScriptDraft; choices: EditChoices; tx: FactoryText; actions?: ReactNode }) {
  const wtx = useWorkText(), text = useWorkEditorText(), { i18n } = useTranslation(), accountId = useCreatorAccount();
  const avatars = usePolled(() => cloud.listAvatars(), 0, "avatars");
  const [busy, setBusy] = useState(false), [error, setError] = useState<unknown>(null), [progress, setProgress] = useState(0);
  const scope = useRef({ id: project.id, accountId, alive: true });
  scope.current = { id: project.id, accountId, alive: true };
  useEffect(() => () => { scope.current.alive = false; }, []);
  const key = useRef(idempotencyKey());
  const inputKey = JSON.stringify([script?.body, project.avatarId]);
  const previousInput = useRef(inputKey);
  if (previousInput.current !== inputKey) { previousInput.current = inputKey; key.current = idempotencyKey(); }
  const locked = useRef(false);
  const avatar = avatars.data?.find(item => item.id === project.avatarId);
  const autoEdit = project.autoEdit !== false;
  const quote = useConfiguredQuote("/api/cloud/content/presenter/quote", avatar?.voiceUrl && script?.body.trim() ? { avatarId: avatar.id, script: script.body.trim(), language: "zh-CN" } : null);
  const editQuote = useConfiguredQuote("/api/jobs/quote", autoEdit ? { durationSeconds: project.durationSeconds ?? 60, trim: choices.trim, output: choices.output } : null);
  const pending = project.presenterStatus && !["done", "completed", "failed", "cancelled"].includes(project.presenterStatus);
  const submit = async () => {
    if (locked.current || !avatar?.voiceUrl || !script?.body.trim() || !accountId || !quote.quote || (autoEdit && (!editQuote.quote || !choices.preset))) return;
    locked.current = true; setBusy(true); setError(null);
    const captured = accountId, id = project.id, current = () => scope.current.alive && scope.current.id === id && scope.current.accountId === captured;
    try {
      const account = await api.nexcutAccountStatus();
      if (!current() || !account.loggedIn || account.user?.id !== captured) return;
      const job = await cloud.submitPresenterJob({ avatarId: avatar.id, script: script.body.trim(), language: "zh-CN", idempotencyKey: key.current });
      if (!current()) return;
      await recordPresenterJob(id, job.jobId, autoEdit ? { ...choices } : undefined);
      patchProject(id, { autoEdit, presenterMode: "avatar", recordedVideo: undefined });
      recordWorkStep(id, "presenter", "running", avatar.name, job.jobId);
      key.current = idempotencyKey();
    } catch (value) { if (current()) setError(value); }
    finally { locked.current = false; if (current()) setBusy(false); }
  };
  const upload = async (file?: File) => {
    if (!file || !accountId || locked.current) return;
    locked.current = true; setBusy(true); setError(null);
    const captured = accountId, id = project.id, current = () => scope.current.alive && scope.current.id === id && scope.current.accountId === captured;
    try {
      const duration = await localVideoDuration(file, new AbortController().signal);
      if (!current()) return;
      await uploadWorkRecording(id, file, captured, current, setProgress);
      if (current()) { patchProject(id, { durationSeconds: duration }); recordWorkStep(id, "presenter", "done", file.name); }
    }
    catch (value) { if (current()) setError(value); }
    finally { locked.current = false; if (current()) setBusy(false); }
  };
  const mode = project.presenterMode ?? "avatar";
  const video = mode === "recorded" && project.recordedVideo ? engineUrl(`/files/${project.recordedVideo.upload}`) : mode === "avatar" ? project.presenterVideo : undefined;
  return <div className="work-presenter"><WorkStageLayout form={<>
    <SegmentedControl label={wtx.stages.presenter} value={mode} options={[{ value: "avatar", label: wtx.avatar }, { value: "recorded", label: wtx.recorded }]}
      onChange={presenterMode => patchProject(project.id, { presenterMode })} disabled={busy || Boolean(pending)} />
    {mode === "recorded" ? <>
      <Field label={wtx.upload}><Input type="file" accept="video/*" disabled={busy || !accountId} onChange={event => void upload(event.currentTarget.files?.[0])} /></Field>
{busy ? <p role="status">{Math.round(progress * 100)}%</p> : null}
      {project.recordedVideo ? <RecordingTranscriptionCard key={project.recordedVideo.upload} project={project} accountId={accountId} /> : null}
    </> : <>
      <Field label={wtx.pickAvatar}><Select value={project.avatarId ?? ""} disabled={busy || Boolean(pending)} onChange={event => { patchProject(project.id, { avatarId: event.currentTarget.value }); setLastAvatar(event.currentTarget.value); key.current = idempotencyKey(); }}>
        <option value="">{wtx.pickAvatar}</option>{avatars.data?.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </Select></Field>
      {!avatars.data?.length ? <p>{wtx.noAvatars}</p> : null}
      {avatar?.imageUrl ? <img className="work-avatar" src={avatar.imageUrl} alt={avatar.name} /> : null}
      {avatar && !avatar.voiceUrl ? <p>{tx.voiceMissing}</p> : null}
      <SettingsToggle label={wtx.autoEdit} checked={autoEdit} onChange={() => patchProject(project.id, { autoEdit: !autoEdit, ...(autoEdit ? { editChoices: undefined } : {}) })} disabled={busy || Boolean(pending)} />
      <div className="work-consent-card"><p>{wtx.consent}</p>
        {!quote.quote || autoEdit && !editQuote.quote ? <small>{wtx.quoteMissing}</small> : null}
        {autoEdit && editQuote.quote ? <small>{quotedLabel(wtx.edit, editQuote.quote, i18n.language)}</small> : null}
        <Button variant="primary" data-action="submit-presenter" disabled={busy || Boolean(pending) || !accountId || !quote.quote || quote.quote.sufficient === false || !avatar?.voiceUrl || !script?.body.trim() || autoEdit && (!choices.preset || !editQuote.quote || editQuote.quote.sufficient === false)} onClick={() => void submit()}>{quotedLabel(busy ? tx.submitting : wtx.makePresenter, quote.quote, i18n.language)}</Button>
      </div>
    </>}
    <ErrorNote error={error ?? avatars.error} tx={tx} />
    </>} actions={actions} output={<>{pending ? <p role="status">{wtx.states.running}</p> : null}{video ? <video controls preload="metadata" src={video} /> : <p className="work-output-empty">{text.noOutput}</p>}</>} />
  </div>;
}
