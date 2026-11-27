import { factoryText } from "../content-factory/text";
import { useTranslation } from "react-i18next";
import { localVideoDuration, useConfiguredQuote, quotedLabel, quoteCopy } from "../creator/useConfiguredQuote";
import { CreatorError } from "../creator/CreatorError";
import { useCreatorAccount } from "../creator/useCreatorAccount";
import { rememberCreatorJob, useCreatorJobStatus } from "../creator/jobStatus";
import { consumeCreatorRoute, useCreatorRouteRequest } from "../creator/jobRoutes";
import { acknowledgeCreatorNavigation } from "../creator/useCreatorJobObserver";
import { EditJobWorkAction } from "../creator/EditJobWorkAction";
// Smart edit page: setup column (video + preset) | tiled portrait job cards. The presets module is AutoeditPresets.tsx.
// Data comes from the local editing engine (engine.ts); nothing here touches the filesystem directly.
import { useEffect, useRef, useState } from "react";
import { Badge, Button, GenerationOverlay, Panel } from "../../components/ui";
import {
  IconChevronLeft,
  IconClose,
  IconDownload,
  IconExternal,
  IconImage,
  IconListChecks,
  IconPlay,
  IconRefresh,
  IconSparkles,
  IconTrash,
  IconVideo,
} from "../../components/icons";
import {
  createJob,
  deleteJob,
  downloadJob,
  openJianying,
  engineUrl,
  uploadVideo,
  useEngine,
  useEscape,
  type JobDetail,
  type JobSummary,
  confirmRender,
  editScene,
  replanJob,
  type StoryboardScene,
  EngineError,
} from "./engine";
import { LoginModal, notifyAccountChanged, openExternal, useAccount } from "./AutoeditAccount";
import { useAutoeditText, type AutoeditText } from "./text";
import { GlyphBadges } from "./Glyphs";
import { SelectedVideoPreview } from "./SelectedVideoPreview";
import { SkeletonGrid } from "./Skeleton";
import { EditOptions, editRequest, useEditChoices } from "./EditOptions";
import { EngineServiceStatus } from "./EngineServiceStatus";
import { engineStatus, hasEngineBridge } from "./engine-client";
import { PublishModal } from "./AutoeditPublish";
import "./autoedit.css";

export function EngineDown({ tx, onRetry }: { tx: AutoeditText; onRetry: () => void }) {
  return (
    <Panel className="page-card autoedit-engine-down">
      <p className="dest-row-meta">{tx.engineDown}</p>
      <Button onClick={() => {
        if (hasEngineBridge()) void engineStatus(true).then(onRetry, onRetry);
        else onRetry();
      }}>
        <IconRefresh size={13} aria-hidden /> {tx.retry}
      </Button>
    </Panel>
  );
}

function timeAgo(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// ---------------------------------------------------------------- Smart edit

export function EditPage() {
  const { i18n } = useTranslation();
  const qtx = quoteCopy(i18n.language);
  const accountId = useCreatorAccount();
  const route = useCreatorRouteRequest(accountId);
  const tx = useAutoeditText();
  const jobs = useEngine<JobSummary[]>("/api/jobs", 4000);
  const account = useAccount();   // 积分在侧边栏左下角（AccountSidebarRow）；这里只用来判断提交前要不要先登录
  const [loginOpen, setLoginOpen] = useState(false);
  // 有任务完成或失败（扣费 / 退回）时刷新余额
  const settled = (jobs.data ?? []).filter((j) => j.status === "done" || j.status === "failed").length;
  useEffect(() => { notifyAccountChanged(); }, [settled]);
  const [rechargeUrl, setRechargeUrl] = useState<string | null>(null);   // 积分不足时提交按钮下给充值入口
  const edit = useEditChoices();
  const { choices, presets } = edit;
  const preset = choices.preset;
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [durationError, setDurationError] = useState(false);
  const [mediaDuration, setMediaDuration] = useState<{ file: File; seconds: number } | null>(null);
  useEffect(() => {
    setMediaDuration(null); setDurationError(false); if (!file) return;
    const controller = new AbortController();
    void localVideoDuration(file, controller.signal).then(seconds => { if (!controller.signal.aborted) setMediaDuration({ file, seconds }); }, () => { if (!controller.signal.aborted) setDurationError(true); });
    return () => controller.abort();
  }, [file]);
  const quote = useConfiguredQuote("/api/jobs/quote", file && mediaDuration?.file === file ? { durationSeconds: mediaDuration.seconds, trim: choices.trim, output: choices.output } : null);
  const canStart = Boolean(file && preset && !busy && !presets.error);
  const start = async () => {
    if (!file || !preset || busy) return;
    setSubmitError(null);
    setRechargeUrl(null);
    if (account.data?.billing && !account.data.loggedIn) {   // 先登录再上传，免得白传一遍
      setLoginOpen(true);
      return;
    }
    try {
      setBusy(`${tx.uploading} 0%`);
      const upload = await uploadVideo(file, (ratio) => setBusy(`${tx.uploading} ${Math.round(ratio * 100)}%`));
      setBusy(tx.submitting);
      const submitted = await createJob({
        upload,
        title: file.name.replace(/\.[^.]+$/, ""),
        ...editRequest(choices),
        // 不停下等分镜确认，直接跑完（用户觉得确认这一步没用）；引擎仍支持 review: true
      });
      if (accountId) rememberCreatorJob(accountId, { kind: "edit", id: submitted.id, title: submitted.title, target: { kind: "edit", jobId: submitted.id }, initialStatus: submitted.status });
      setFile(null);
      void jobs.reload();
      notifyAccountChanged();
    } catch (err) {
      if (err instanceof EngineError && err.code === "LOGIN_REQUIRED") {
        setLoginOpen(true);
        notifyAccountChanged();
      } else if (err instanceof EngineError && err.code === "INSUFFICIENT_CREDITS") {
        setRechargeUrl(String(err.data.rechargeUrl ?? account.data?.rechargeUrl ?? ""));
        notifyAccountChanged();
      }
      setSubmitError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  };
  const [openJob, setOpenJob] = useState<string | null>(null);
  useEffect(() => {
    if (accountId) for (const job of jobs.data ?? []) rememberCreatorJob(accountId, { kind: "edit", id: job.id, title: job.title, target: { kind: "edit", jobId: job.id }, initialStatus: job.status });
  }, [accountId, jobs.data]);
  useEffect(() => {
    if (route?.target.kind === "edit") setOpenJob(route.target.jobId);
  }, [route]);
  useEffect(() => {
    if (!accountId || route?.target.kind !== "edit" || openJob !== route.target.jobId) return;
    void acknowledgeCreatorNavigation(accountId, route.noticeId).catch(error => console.warn("[creator] navigation acknowledgement failed", error));
    consumeCreatorRoute(route.sequence);
  }, [accountId, route, openJob]);
  const [playing, setPlaying] = useState<JobSummary | null>(null);
  const [publishing, setPublishing] = useState<JobSummary | null>(null);
  const presetTitle = (id: string) => presets.data?.find((p) => p.id === id)?.title ?? id;

  if (openJob) {
    return <JobDetailView id={openJob} tx={tx} presetTitle={presetTitle} onBack={() => setOpenJob(null)} />;
  }
  const engineDown = presets.error || jobs.error;
  return (
    <div className="route-scroll autoedit-edit-route">
      <div className="page-frame autoedit-frame-wide">
        <div className="page-header">
          <div>
            <h1 className="page-title">{tx.editTitle}</h1>
            <p className="dest-row-meta">{tx.editDesc}</p>
          </div>
        </div>
        {loginOpen ? (
          <LoginModal tx={tx} onClose={() => setLoginOpen(false)} onDone={() => { setLoginOpen(false); setSubmitError(null); notifyAccountChanged(); }} />
        ) : null}
        <EngineServiceStatus tx={tx} onReady={() => { void presets.reload(); void jobs.reload(); }} />
        {engineDown ? <EngineDown tx={tx} onRetry={() => { void presets.reload(); void jobs.reload(); }} /> : null}

        <div className="autoedit-columns">
          <section className="autoedit-col autoedit-setup">
            <div className="autoedit-setup-body">
              <h2 className="autoedit-col-title">① {tx.colVideo}</h2>
              <label
                className={`autoedit-drop ${file ? "has-file" : ""}`}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  const dropped = event.dataTransfer.files?.[0];
                  if (dropped && dropped.type.startsWith("video/")) setFile(dropped);
                }}
              >
                <input
                  type="file"
                  accept="video/mp4,video/quicktime,video/*"
                  hidden
                  onChange={(event) => {
                    setFile(event.currentTarget.files?.[0] ?? null);
                    event.currentTarget.value = "";
                  }}
                />
                {file ? <><SelectedVideoPreview file={file} tx={tx} /><Badge>{tx.videoSelected}</Badge></> : <GlyphBadges names={["video"]} />}
                <strong>{file?.name ?? tx.dropTitle}</strong>
                <span>{file ? tx.dropChange : tx.dropFormats}</span>
              </label>

              <EditOptions state={edit} tx={tx} first={2} />
            </div>
            <Button
              variant="primary"
              className="autoedit-start-btn"
              disabled={!canStart}
              title={!file || !preset ? tx.startNeeds : undefined}
              onClick={() => void start()}
            >
              <IconSparkles size={14} aria-hidden /> {busy ?? (!file ? qtx.noVideo : quotedLabel(tx.start, quote.quote, i18n.language))}
            </Button>
            {file ? <small className="cf-note">{quote.quote ? `${qtx.service} · ${qtx.separate}` : quote.error || durationError ? qtx.unavailable : qtx.waiting}</small> : null}
            {file ? <small className="cf-note">{factoryText(i18n.language).editCloudDisclosure}</small> : null}
            {submitError ? <CreatorError error={submitError} /> : null}
            {rechargeUrl ? (
              <button type="button" className="autoedit-act primary autoedit-recharge-btn" onClick={() => openExternal(rechargeUrl)}>
                {tx.recharge}
              </button>
            ) : null}
          </section>

          <section className="autoedit-col autoedit-jobs">
            <h2 className="autoedit-col-title">{tx.colJobs}</h2>
            {jobs.data && jobs.data.length === 0 ? <p className="dest-row-meta">{tx.jobsEmpty}</p> : null}
            {!jobs.data && !jobs.error ? <SkeletonGrid count={12} gridClass="autoedit-job-list" cardClass="autoedit-skel-job" /> : null}
            <div className="autoedit-job-list">
              {(jobs.data ?? []).map((job) => (
                <JobCard
                  key={job.id}
                  job={job}
                  tx={tx}
                  onFailedDetail={() => setOpenJob(job.id)}
                  onPlay={() => setPlaying(job)}
                  onPublish={() => setPublishing(job)}
                  onChanged={() => void jobs.reload()}
                />
              ))}
            </div>
          </section>
        </div>
      </div>
      {playing ? <PlayModal job={playing} onClose={() => setPlaying(null)} /> : null}
      {publishing ? <PublishModal job={publishing} tx={tx} onClose={() => setPublishing(null)} /> : null}
    </div>
  );
}

function isRendering(job: Pick<JobSummary, "status">): boolean {
  return job.status === "queued" || job.status === "running";
}
function jobPercent(job: Pick<JobSummary, "progress">): number | null {
  return Number.isFinite(job.progress) ? Math.round(Math.max(0, Math.min(1, job.progress)) * 100) : null;
}

function JobCard({ job, tx, onFailedDetail, onPlay, onPublish, onChanged }: {
  job: JobSummary;
  tx: AutoeditText;
  onFailedDetail: () => void;
  onPlay: () => void;
  onPublish: () => void;
  onChanged: () => void;
}) {
  const accountId = useCreatorAccount();
  const observed = useCreatorJobStatus(accountId, "edit", job.id);
  job = observed?.data ?? job;
  const done = job.status === "done";
  const failed = job.status === "failed";
  const review = job.status === "review";
  const historical = job.status === "planned" || job.status === "draft";
  const pending = isRendering(job), percent = jobPercent(job);
  const [confirming, setConfirming] = useState(false);
  const [restartAsk, setRestartAsk] = useState(false);   // 剪映开着、草稿比它新：第二次点击才重启剪映
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const act = async (fn: () => Promise<unknown>, okNote?: string) => {
    if (locked.current) return;
    locked.current = true; setBusy(true); setNote(null);
    try {
      await fn();
      if (alive.current) { if (okNote) setNote(okNote); onChanged(); }
    } catch (err) {
      if (alive.current) setNote(err instanceof Error ? err.message : String(err));
    } finally {
      locked.current = false;
      if (alive.current) { setBusy(false); setConfirming(false); }
    }
  };
  return (
    <div className={`autoedit-job ${job.status}`} onMouseLeave={() => { setConfirming(false); setRestartAsk(false); }}>
      <div className="autoedit-job-thumb">
        {pending ? <div className="autoedit-generation-background"><GenerationOverlay seed={`smart-edit:${job.id}`} pending label="" failureLabel={tx.jobPreviewUnavailable} /></div>
          : job.thumb ? <img src={engineUrl(job.thumb)} alt="" /> : <IconVideo size={22} aria-hidden />}
        <span className={`autoedit-chip ${job.status}`}>
          {job.status === "done" && !job.video ? tx.draftOnly : (tx.status[job.status] ?? job.status)}
        </span>
        {job.duration ? <span className="autoedit-job-dur">{job.duration}{tx.seconds}</span> : null}
        {pending ? (
          <div className="autoedit-job-progress" role="status" aria-label={`${tx.status[job.status]}${percent === null ? "" : ` ${percent}%`}`}>
            {percent !== null ? <><strong>{percent}%</strong><div className="autoedit-progress"><div style={{ width: `${percent}%` }} /></div></> : null}
            <span>{job.stage || tx.status[job.status]}</span>
          </div>
        ) : null}
        {done || failed || review || historical ? (
          <div className="autoedit-job-actions">
            {review || historical ? (
              <Button type="button" className="autoedit-act primary" disabled={busy} onClick={onFailedDetail}>
                <IconListChecks size={14} aria-hidden /> {review ? tx.reviewStoryboard : job.status === "planned" ? tx.viewStoryboard : tx.jobScenes}
              </Button>
            ) : done ? (
              <>
                {job.video ? (
                  <>
                    <Button type="button" className="autoedit-act primary" disabled={busy} onClick={onPlay}>
                      <IconPlay size={14} aria-hidden /> {tx.play}
                    </Button>
                    <Button type="button" className="autoedit-act" disabled={busy} onClick={() => void act(() => downloadJob(job.id), tx.downloaded)}>
                      <IconDownload size={14} aria-hidden /> {tx.download}
                    </Button>
                  </>
                ) : null}
                <Button
                  type="button"
                  className={`autoedit-act ${job.video ? "" : "primary"} ${restartAsk ? "confirming" : ""}`}
                  disabled={busy || !job.drafts.length}
                  title={job.drafts.length ? job.drafts[job.drafts.length - 1] : tx.jobDraftsNone}
                  onClick={() =>
                    void act(async () => {
                      const res = await openJianying(job.id, restartAsk);
                      if (alive.current) {
                        setRestartAsk(Boolean(res.needsRestart));
                        setNote(res.needsRestart ? tx.jianyingNeedsRestart : tx.openedJianying);
                      }
                    })
                  }
                >
                  <IconExternal size={14} aria-hidden /> {restartAsk ? tx.restartJianying : tx.openJianying}
                </Button>
                <Button type="button" className="autoedit-act" disabled={busy} onClick={onPublish}>
                  <IconImage size={14} aria-hidden /> {tx.publish}
                </Button>
              </>
            ) : job.creditsError ? (
              <Button type="button" className="autoedit-act primary" disabled={busy} title={job.creditsError.error} onClick={() => openExternal(job.creditsError?.rechargeUrl)}>
                {tx.creditsShort} · {tx.recharge}
              </Button>
            ) : (
              <Button type="button" className="autoedit-act primary" disabled={busy} onClick={onFailedDetail}>
                {tx.viewReason}
              </Button>
            )}
            <Button
              type="button"
              className={`autoedit-act danger ${confirming ? "confirming" : ""}`}
              disabled={busy}
              data-action="delete-edit-job"
              onClick={() => (confirming ? void act(() => deleteJob(job.id)) : setConfirming(true))}
            >
              <IconTrash size={14} aria-hidden /> {confirming ? tx.confirmDelete : tx.delete}
            </Button>
            {note ? <span className="autoedit-act-note" role="status">{note}</span> : null}
          </div>
        ) : null}
      </div>
      <div className="autoedit-job-body">
        <strong className="autoedit-job-title">{job.title}</strong>
        <EditJobWorkAction job={job} />
        {job.credits?.total ? (
          <span className="autoedit-job-credits">{tx.spent} {job.credits.total.toLocaleString()} {tx.credits}</span>
        ) : null}
      </div>
    </div>
  );
}

const clock = (t: number | null) => (t == null ? "-" : `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`);

/** 分镜确认：渲染前看每段用什么组件、配什么素材；可删一段、换外观，确认后才渲染。 */
function StoryboardView({ jobId, scenes, tx, onDone, readOnly = false }: {
  jobId: string;
  scenes: StoryboardScene[];
  tx: AutoeditText;
  onDone: () => void;
  readOnly?: boolean;
}) {
  const [list, setList] = useState(scenes);
  useEffect(() => setList(scenes), [scenes]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const run = async (key: string, fn: () => Promise<{ storyboard?: StoryboardScene[] } | Record<string, unknown>>, leave = false) => {
    setBusy(key);
    setError(null);
    try {
      const res = await fn();
      if ("storyboard" in res && Array.isArray(res.storyboard)) setList(res.storyboard as StoryboardScene[]);
      if (leave) onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
      setDeleting(null);
    }
  };
  return (
    <div className="autoedit-storyboard">
      <div className="autoedit-storyboard-bar">
        <h2 className="autoedit-col-title">
          {tx.storyboardTitle} · {list.length}
        </h2>
        {!readOnly ? <div className="autoedit-storyboard-actions">
          <button type="button" className="autoedit-act" disabled={busy !== null} onClick={() => void run("replan", () => replanJob(jobId), true)}>
            <IconRefresh size={14} aria-hidden /> {tx.replan}
          </button>
          <button
            type="button"
            className="autoedit-act primary"
            disabled={busy !== null || list.length === 0}
            onClick={() => void run("render", () => confirmRender(jobId), true)}
          >
            <IconPlay size={14} aria-hidden /> {tx.startRender}
          </button>
        </div> : null}
      </div>
      {error ? <p className="autoedit-error">{error}</p> : null}
      <ol className="autoedit-sb-list">
        {list.map((s) => (
          <li key={s.id} className={`autoedit-sb-row ${busy === s.id ? "busy" : ""}`} onMouseLeave={() => setDeleting(null)}>
            <span className="autoedit-sb-time">
              {clock(s.start)}–{clock(s.end)}
            </span>
            <div className="autoedit-sb-thumb">{s.thumbs[0] ? <img src={engineUrl(s.thumbs[0])} alt="" /> : null}</div>
            <div className="autoedit-sb-body">
              <strong>{s.name}</strong>
              {s.shown.length ? (
                <div className="autoedit-sb-shown">
                  {s.shown.map((x, i) => (
                    <span key={i}>{x}</span>
                  ))}
                </div>
              ) : null}
              <p className="autoedit-sb-said">{s.said}</p>
            </div>
            {!readOnly ? <div className="autoedit-sb-tools">
              {s.variant ? (
                <div className="autoedit-sb-variants" role="radiogroup" aria-label={s.name}>
                  {s.variant.options.map((v) => (
                    <button
                      key={v}
                      type="button"
                      role="radio"
                      aria-checked={v === s.variant?.value}
                      className={v === s.variant?.value ? "selected" : ""}
                      disabled={busy !== null}
                      onClick={() => void run(s.id, () => editScene(jobId, s.id, { variant: v }))}
                    >
                      {tx.variantNames[v] ?? v}
                    </button>
                  ))}
                </div>
              ) : null}
              <button
                type="button"
                className={`autoedit-act danger ${deleting === s.id ? "confirming" : ""}`}
                disabled={busy !== null}
                aria-label={tx.delete}
                onClick={() => (deleting === s.id ? void run(s.id, () => editScene(jobId, s.id, { delete: true })) : setDeleting(s.id))}
              >
                <IconTrash size={14} aria-hidden />
                {deleting === s.id ? ` ${tx.confirmDeleteScene}` : null}
              </button>
            </div> : null}
          </li>
        ))}
      </ol>
    </div>
  );
}

function PlayModal({ job, onClose }: { job: JobSummary; onClose: () => void }) {
  useEscape(onClose);
  return (
    <div className="autoedit-modal-backdrop" onClick={onClose} role="presentation">
      <div className="autoedit-player-modal" onClick={(event) => event.stopPropagation()} role="dialog" aria-label={job.title}>
        <button type="button" className="autoedit-modal-close" onClick={onClose} aria-label="close">
          <IconClose size={16} aria-hidden />
        </button>
        {job.video ? <video src={engineUrl(job.video)} controls autoPlay /> : null}
        <strong>{job.title}</strong>
      </div>
    </div>
  );
}

function JobDetailView({ id, tx, presetTitle, onBack }: {
  id: string;
  tx: AutoeditText;
  presetTitle: (id: string) => string;
  onBack: () => void;
}) {
  const [polling, setPolling] = useState(true);
  const job = useEngine<JobDetail>(`/api/jobs/${encodeURIComponent(id)}`, polling ? 4000 : 0);
  const d = job.data;
  useEffect(() => { if (d) setPolling(isRendering(d)); }, [d]);
  const historical = d?.status === "planned" || d?.status === "draft";
  const hasStoryboard = d?.status === "review" || (d?.status === "planned" && Boolean(d.storyboard?.length));
  const pending = Boolean(d && isRendering(d));
  const percent = d ? jobPercent(d) : null;
  const mediaSrc = d?.status === "done" && d.video ? engineUrl(d.video) : undefined;
  const label = d ? `${tx.status[d.status] ?? d.status}${percent === null ? "" : ` ${percent}%`}${d.stage ? ` · ${d.stage}` : ""}` : "";
  return (
    <div className="route-scroll">
      <div className="page-frame autoedit-frame-wide">
        <div className="page-header">
          <div>
            <button type="button" className="autoedit-back" onClick={onBack}>
              <IconChevronLeft size={14} aria-hidden /> {tx.back}
            </button>
            <h1 className="page-title">{d?.title ?? id}</h1>
            <p className="dest-row-meta">
              {d ? `${presetTitle(d.style)} · ${d.duration ?? "-"}${tx.seconds} · ${d.sceneCount} ${tx.scenes} · ${timeAgo(d.updatedAt)}` : ""}
            </p>
          </div>
        </div>
        {job.error ? <EngineDown tx={tx} onRetry={() => void job.reload()} /> : null}
        {d?.status === "failed" ? (
          <Panel className="page-card autoedit-failed">
            <h2 className="autoedit-col-title">{tx.failedTitle}</h2>
            <CreatorError error={d.error} />
            {d.log ? (
              <details className="autoedit-review">
                <summary>{tx.jobLog}</summary>
                <pre>{d.log}</pre>
              </details>
            ) : null}
          </Panel>
        ) : null}
        {historical ? <Panel className="page-card autoedit-legacy-plan"><p role="status">{tx.legacyPlan}</p></Panel> : null}
        {d && hasStoryboard ? (
          <StoryboardView jobId={id} scenes={d.storyboard ?? []} tx={tx} onDone={onBack} readOnly={historical} />
        ) : null}
        {d && d.status !== "failed" && !hasStoryboard ? (
          <div className="autoedit-job-detail">
            <div className="autoedit-player autoedit-generation-player">
              <GenerationOverlay seed={`smart-edit-detail:${d.id}`} pending={pending} mediaSrc={mediaSrc} label={pending ? label : tx.previewLoading} failureLabel={tx.jobPreviewUnavailable}>
                {mediaSrc ? <video key={mediaSrc} src={mediaSrc} controls playsInline preload="auto" /> : <div className="autoedit-generation-placeholder"><IconVideo size={26} aria-hidden /></div>}
              </GenerationOverlay>
            </div>
            <div className="autoedit-job-side">
              <Panel className="page-card">
                <h2 className="autoedit-col-title">{tx.jobDrafts}</h2>
                {d.drafts.length ? (
                  <>
                    <ul className="autoedit-list">
                      {d.drafts.map((name) => (
                        <li key={name}>{name}</li>
                      ))}
                    </ul>
                    <p className="dest-row-meta">{tx.jobDraftsHint}</p>
                  </>
                ) : (
                  <p className="dest-row-meta">{tx.jobDraftsNone}</p>
                )}
              </Panel>
              <Panel className="page-card">
                <h2 className="autoedit-col-title">{tx.jobScenes}</h2>
                <ol className="autoedit-scenes">
                  {d.scenes.map((s) => (
                    <li key={s.id}>
                      <strong>{s.name}</strong>
                      <span>
                        「{s.from}」→「{s.to}」
                      </span>
                      {s.note ? <em>{s.note}</em> : null}
                    </li>
                  ))}
                </ol>
              </Panel>
              {d.review ? (
                <details className="autoedit-review">
                  <summary>{tx.jobReview}</summary>
                  <pre>{d.review}</pre>
                </details>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
