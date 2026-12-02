import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { Button, Input, SegmentedControl, SettingsToggle } from "../../components/ui";
import { IconVideo } from "../../components/icons";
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
import { WorkVideoOutput } from "./WorkVideoOutput";
import type { ProjectProgress } from "./projectProgress";
import { jobState } from "./contentModel";
import { WorkAvatarPicker } from "./WorkAvatarPicker";
import { useWorkPresenterText } from "./workPresenterText";
import { ACCOUNT_EVENT } from "../autoedit/AutoeditAccount";
import { PROFILE_EVENT, profileScope, profileScopeKey, scopeIsCurrent } from "./profileScope";
import "./work-presenter.css";

type PresenterProps = { project: ContentProject; script?: ScriptDraft; choices: EditChoices; tx: FactoryText; actions?: ReactNode; progress?: ProjectProgress };

export function WorkPresenterStep(props: PresenterProps) {
  const accountId = useCreatorAccount(), [ownerRevision, setOwnerRevision] = useState(0);
  // A same-owner account refresh must not turn an uncertain retry into a new paid operation.
  const key = useRef(idempotencyKey()), keyOwner = useRef<string | null>(null), previousInput = useRef("");
  const input = JSON.stringify([props.project.id, props.script?.body, props.project.avatarId]);
  if (previousInput.current !== input || accountId && keyOwner.current !== accountId) {
    previousInput.current = input;
    if (accountId) keyOwner.current = accountId;
    key.current = idempotencyKey();
  }
  useEffect(() => {
    const changed = () => setOwnerRevision(value => value + 1);
    window.addEventListener(ACCOUNT_EVENT, changed);
    window.addEventListener(PROFILE_EVENT, changed);
    return () => { window.removeEventListener(ACCOUNT_EVENT, changed); window.removeEventListener(PROFILE_EVENT, changed); };
  }, []);
  return <WorkPresenterForm key={JSON.stringify([props.project.id, accountId, profileScopeKey(), ownerRevision])} {...props} accountId={accountId} requestKey={key} />;
}

function hasPendingJob(project: ContentProject): boolean {
  const active = (status?: string) => Boolean(status && !["done", "completed", "failed", "cancelled"].includes(status));
  return active(project.presenterStatus) || active(project.editStatus) || ["queued", "running"].includes(project.recordedVideo?.transcriptionStatus ?? "");
}

function WorkPresenterForm({ project, script, choices, tx, actions, progress: jobProgress, accountId, requestKey: key }: PresenterProps & { accountId: string | null; requestKey: RefObject<string> }) {
  const wtx = useWorkText(), ptx = useWorkPresenterText(), { i18n } = useTranslation();
  const avatars = usePolled(() => cloud.listAvatars(), 0, "avatars");
  const [busy, setBusy] = useState(false), [error, setError] = useState<unknown>(null), [progress, setProgress] = useState(0);
  const [validation, setValidation] = useState(false), [dragging, setDragging] = useState(false), [uploadName, setUploadName] = useState("");
  const fileInput = useRef<HTMLInputElement>(null), uploadId = useId();
  const scope = useRef(true);
  useEffect(() => {
    scope.current = true;
    const invalidate = () => { scope.current = false; };
    window.addEventListener(ACCOUNT_EVENT, invalidate);
    window.addEventListener(PROFILE_EVENT, invalidate);
    return () => { invalidate(); window.removeEventListener(ACCOUNT_EVENT, invalidate); window.removeEventListener(PROFILE_EVENT, invalidate); };
  }, []);
  const locked = useRef(false);
  const avatar = avatars.data?.find(item => item.id === project.avatarId);
  const autoEdit = project.autoEdit !== false;
  const quote = useConfiguredQuote("/api/cloud/content/presenter/quote", avatar?.voiceUrl && script?.body.trim() ? { avatarId: avatar.id, script: script.body.trim(), language: "zh-CN" } : null);
  const editQuote = useConfiguredQuote("/api/jobs/quote", autoEdit ? { durationSeconds: project.durationSeconds ?? 60, trim: choices.trim, output: choices.output } : null);
  const pending = hasPendingJob(project);
  const disabled = busy || pending || !accountId;
  const canChange = () => !locked.current && !disabled && scope.current && !hasPendingJob(currentFactory().projects.find(item => item.id === project.id) ?? project);
  const submit = async () => {
    if (!canChange() || quote.quote?.sufficient === false || autoEdit && editQuote.quote?.sufficient === false || !avatar?.voiceUrl || !script?.body.trim() || !accountId || !quote.quote || (autoEdit && (!editQuote.quote || !choices.preset))) return;
    locked.current = true; setBusy(true); setError(null);
    const captured = accountId, id = project.id, owner = profileScope(), submittedKey = key.current, current = () => scope.current && scopeIsCurrent(owner);
    try {
      const account = await api.nexcutAccountStatus();
      if (!current() || !account.loggedIn || account.user?.id !== captured || hasPendingJob(currentFactory().projects.find(item => item.id === id) ?? project)) return;
      const job = await cloud.submitPresenterJob({ avatarId: avatar.id, script: script.body.trim(), language: "zh-CN", idempotencyKey: submittedKey });
      if (!current()) return;
      await recordPresenterJob(id, job.jobId, autoEdit ? { ...choices } : undefined);
      if (!current()) return;
      patchProject(id, { autoEdit, presenterMode: "avatar", recordedVideo: undefined });
      recordWorkStep(id, "presenter", "running", avatar.name, job.jobId);
      key.current = idempotencyKey();
    } catch (value) { if (current()) setError(value); }
    finally { locked.current = false; if (current()) setBusy(false); }
  };
  const upload = async (files: FileList | File[] | null) => {
    if (!files?.length || !accountId || !canChange()) return;
    const file = files[0];
    setDragging(false); setError(null);
    if (files.length !== 1 || !file.size || file.size > 4 * 1024 ** 3 || !file.type.startsWith("video/")) { setValidation(true); return; }
    setValidation(false); locked.current = true; setBusy(true); setProgress(0); setUploadName(file.name);
    const captured = accountId, id = project.id, owner = profileScope();
    const current = () => scope.current && scopeIsCurrent(owner) && !hasPendingJob(currentFactory().projects.find(item => item.id === id) ?? project);
    try {
      const duration = await localVideoDuration(file, new AbortController().signal);
      if (!current()) return;
      await uploadWorkRecording(id, file, captured, current, ratio => { if (current()) setProgress(ratio); });
      if (current()) { patchProject(id, { durationSeconds: duration }); recordWorkStep(id, "presenter", "done", file.name); }
    }
    catch (value) { if (current()) setError(value); }
    finally { locked.current = false; if (scope.current && scopeIsCurrent(owner)) { setBusy(false); setUploadName(""); } }
  };
  const mode = project.presenterMode ?? "avatar";
  const presenterState = jobProgress?.stages.presenter ?? (project.presenterJobId ? jobState(project.presenterStatus) : "missing");
  const presenterPending = mode === "avatar" && (busy || ["queued", "running"].includes(presenterState));
  const presenterFailure = mode === "avatar" && !busy && presenterState === "failed" ? jobProgress?.presenterError || tx.states.failed : undefined;
  const video = mode === "recorded" && project.recordedVideo ? engineUrl(`/files/${project.recordedVideo.upload}`) : mode === "avatar" ? jobProgress ? jobProgress.presenterVideo : project.presenterVideo : undefined;
  return <div className="work-presenter"><WorkStageLayout form={<>
    <SegmentedControl className="work-presenter-mode" label={wtx.stages.presenter} value={mode} options={[{ value: "avatar", label: ptx.avatar }, { value: "recorded", label: ptx.recorded }]}
      onChange={presenterMode => { if (canChange()) patchProject(project.id, { presenterMode }); }} disabled={disabled} />
    {pending ? <p className="work-presenter-hint" role="status">{ptx.pending}</p> : null}
    {mode === "recorded" ? <>
      <section className={`work-recording-drop${dragging && !disabled ? " is-dragging" : ""}`} aria-label={wtx.upload} aria-disabled={disabled} aria-busy={busy}
        onDragOver={event => { event.preventDefault(); event.dataTransfer.dropEffect = disabled ? "none" : "copy"; if (!disabled) setDragging(true); }}
        onDragLeave={event => { if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
        onDrop={event => { event.preventDefault(); setDragging(false); if (canChange()) void upload(event.dataTransfer.files); }}>
        <IconVideo size={28} aria-hidden />
        <strong className="work-recording-name">{busy ? uploadName : project.recordedVideo?.name || ptx.dropVideo}</strong>
        <p id={`${uploadId}-hint`}>{ptx.videoHint}</p>
        <Input ref={fileInput} className="work-recording-file" type="file" accept="video/*" disabled={disabled} aria-label={wtx.upload} aria-describedby={`${uploadId}-hint`}
          onChange={event => { const files = Array.from(event.currentTarget.files ?? []); event.currentTarget.value = ""; void upload(files); }} />
        <Button type="button" data-action="pick-work-recording" disabled={disabled} aria-describedby={`${uploadId}-hint`} onClick={() => { if (canChange()) fileInput.current?.click(); }}>{project.recordedVideo ? ptx.replaceVideo : ptx.chooseVideo}</Button>
        <small>{!accountId ? tx.loginHint : wtx.uploadOnly}</small>
        {busy ? <div className="work-recording-progress" role="status"><span>{progress ? ptx.uploadingVideo : ptx.preparingVideo} {Math.round(progress * 100)}%</span><progress max={100} value={Math.round(progress * 100)} aria-label={ptx.uploadProgress} /></div> : null}
      </section>
      {validation ? <p role="alert" data-recording-validation>{wtx.invalidVideo}</p> : null}
      {project.recordedVideo ? <RecordingTranscriptionCard key={project.recordedVideo.upload} project={project} accountId={accountId} /> : null}
    </> : <>
      <WorkAvatarPicker avatars={avatars.data ?? []} value={project.avatarId} loading={avatars.loading} error={avatars.error} disabled={disabled} tx={tx}
        onRetry={() => void avatars.reload()} onChange={id => { if (canChange()) { patchProject(project.id, { avatarId: id }); setLastAvatar(id); key.current = idempotencyKey(); } }} />
      {avatar && !avatar.voiceUrl ? <p>{tx.voiceMissing}</p> : null}
      <SettingsToggle label={wtx.autoEdit} checked={autoEdit} onChange={() => { if (canChange()) patchProject(project.id, { autoEdit: !autoEdit, ...(autoEdit ? { editChoices: undefined } : {}) }); }} disabled={disabled} />
      <div className="work-consent-card"><p>{wtx.consent}</p>
        {!quote.quote || autoEdit && !editQuote.quote ? <small>{wtx.quoteMissing}</small> : null}
        {autoEdit && editQuote.quote ? <small>{quotedLabel(wtx.edit, editQuote.quote, i18n.language)}</small> : null}
        <Button variant="primary" data-action="submit-presenter" disabled={disabled || !quote.quote || quote.quote.sufficient === false || !avatar?.voiceUrl || !script?.body.trim() || autoEdit && (!choices.preset || !editQuote.quote || editQuote.quote.sufficient === false)} onClick={() => void submit()}>{quotedLabel(busy ? tx.submitting : wtx.makePresenter, quote.quote, i18n.language)}</Button>
      </div>
    </>}
    <ErrorNote error={error} tx={tx} />
    </>} actions={actions} output={<>
      <WorkVideoOutput seed={`${project.id}:presenter:${mode === "recorded" ? project.recordedVideo?.upload ?? "idle" : project.presenterJobId ?? "idle"}`}
        pending={presenterPending} mediaSrc={video} poster={jobProgress ? jobProgress.presenterCover : project.presenterCover}
        label={tx.makingPresenter} failure={presenterFailure} tx={tx} />
      <ErrorNote error={jobProgress?.error} tx={tx} />
    </>} />
  </div>;
}
