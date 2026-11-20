// Smart edit page: setup column (video + preset) | tiled portrait job cards. The presets module is AutoeditPresets.tsx.
// Data comes from the local editing engine (engine.ts); nothing here touches the filesystem directly.
import { useEffect, useState } from "react";
import { Button, Panel } from "../../components/ui";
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
  type MaterialFolder,
  type MaterialSource,
  type OutputMode,
  type HookChoice,
  type TrimMode,
  type BgmMode,
  type JobSummary,
  type PresetSummary,
  confirmRender,
  editScene,
  replanJob,
  type StoryboardScene,
  EngineError,
  type AccountState,
} from "./engine";
import { AccountBadge, LoginModal, openExternal } from "./AutoeditAccount";
import { useAutoeditText, type AutoeditText } from "./text";
import { Glyph, GlyphBadges, type GlyphName } from "./Glyphs";
import { SkeletonBlock, SkeletonGrid } from "./Skeleton";
import { PublishModal } from "./AutoeditPublish";
import "./autoedit.css";

export function EngineDown({ tx, onRetry }: { tx: AutoeditText; onRetry: () => void }) {
  return (
    <Panel className="page-card autoedit-engine-down">
      <p className="dest-row-meta">{tx.engineDown}</p>
      <Button onClick={onRetry}>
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

const MATERIAL_SOURCES: MaterialSource[] = ["none", "stock", "ai", "mine"];
const OUTPUT_MODES: OutputMode[] = ["draft", "video", "both"];
const TRIM_MODES: TrimMode[] = ["full", "pauses", "none"];
const TRIM_GLYPH: Record<TrimMode, GlyphName> = { full: "sparkle", pauses: "video", none: "none" };
const BGM_MODES: BgmMode[] = ["auto", "none"];
const BGM_GLYPH: Record<BgmMode, GlyphName> = { auto: "sparkle", none: "none" };
const LAST_PRESET_KEY = "autoedit.lastPreset";
const SOURCE_GLYPH: Record<MaterialSource, GlyphName> = { none: "none", stock: "globe", ai: "sparkle", mine: "folder" };
const OUTPUT_GLYPH: Record<OutputMode, GlyphName> = { draft: "draft", video: "film", both: "both" };
const hookGlyph = (value: HookChoice): GlyphName => (value === "none" ? "none" : value === "auto" ? "sparkle" : "face");

export function EditPage() {
  const tx = useAutoeditText();
  const presets = useEngine<PresetSummary[]>("/api/presets");
  const jobs = useEngine<JobSummary[]>("/api/jobs", 4000);
  const account = useEngine<AccountState>("/api/account", 60000);
  const [loginOpen, setLoginOpen] = useState(false);
  // 有任务完成或失败（扣费 / 退回）时刷新余额
  const settled = (jobs.data ?? []).filter((j) => j.status === "done" || j.status === "failed").length;
  const reloadAccount = account.reload;
  useEffect(() => { void reloadAccount(); }, [settled, reloadAccount]);
  const [rechargeUrl, setRechargeUrl] = useState<string | null>(null);   // 积分不足时提交按钮下给充值入口
  const [preset, setPresetState] = useState<string | null>(() => localStorage.getItem(LAST_PRESET_KEY));
  const [pickingPreset, setPickingPreset] = useState(false);
  const setPreset = (id: string) => {
    setPresetState(id);
    localStorage.setItem(LAST_PRESET_KEY, id);
  };
  // 默认选中：上次用的预设；没有（或已被删）就选第一个
  useEffect(() => {
    const list = presets.data;
    if (list?.length && !list.some((p) => p.id === preset)) setPresetState(list[0].id);
  }, [presets.data, preset]);
  const current = presets.data?.find((p) => p.id === preset);
  const [source, setSource] = useState<MaterialSource>("stock");   // 默认网络素材
  const [materialFolder, setMaterialFolder] = useState("");
  const [output, setOutput] = useState<OutputMode>("draft");
  const [trim, setTrim] = useState<TrimMode>("full");   // 默认去气口和口误
  const [bgm, setBgm] = useState<BgmMode>("auto");      // 默认按内容自动配乐
  // 开场是可选项：默认不要；可选“自动”或当前预设推荐的手法。换预设后手法不在新预设里就回到“不要”。
  const [hook, setHook] = useState<HookChoice>("none");
  const hookChoices: HookChoice[] = ["none", "auto", ...(current?.hooks ?? [])];
  useEffect(() => {
    if (hook !== "none" && hook !== "auto" && !(current?.hooks ?? []).includes(hook)) setHook("none");
  }, [current, hook]);
  const folders = useEngine<MaterialFolder[]>(source === "mine" ? "/api/materials/folders" : null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const canStart = Boolean(file && preset && !busy && !presets.error);
  const start = async () => {
    if (!file || !preset) return;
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
      await createJob({
        upload,
        preset,
        title: file.name.replace(/\.[^.]+$/, ""),
        materials: source,
        materialsFolder: source === "mine" && materialFolder ? materialFolder : undefined,
        output,
        hook,
        trim,
        bgm,
        // 不停下等分镜确认，直接跑完（用户觉得确认这一步没用）；引擎仍支持 review: true
      });
      setFile(null);
      void jobs.reload();
      void account.reload();
    } catch (err) {
      if (err instanceof EngineError && err.code === "LOGIN_REQUIRED") {
        setLoginOpen(true);
        void account.reload();
      } else if (err instanceof EngineError && err.code === "INSUFFICIENT_CREDITS") {
        setRechargeUrl(String(err.data.rechargeUrl ?? account.data?.rechargeUrl ?? ""));
        void account.reload();
      }
      setSubmitError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  };
  const [openJob, setOpenJob] = useState<string | null>(null);
  const [playing, setPlaying] = useState<JobSummary | null>(null);
  const [publishing, setPublishing] = useState<JobSummary | null>(null);
  const presetTitle = (id: string) => presets.data?.find((p) => p.id === id)?.title ?? id;

  if (openJob) {
    return <JobDetailView id={openJob} tx={tx} presetTitle={presetTitle} onBack={() => setOpenJob(null)} />;
  }
  const engineDown = presets.error && jobs.error;
  return (
    <div className="route-scroll autoedit-edit-route">
      <div className="page-frame autoedit-frame-wide">
        <div className="page-header">
          <div>
            <h1 className="page-title">{tx.editTitle}</h1>
            <p className="dest-row-meta">{tx.editDesc}</p>
          </div>
          <AccountBadge account={account.data} tx={tx} onLogin={() => setLoginOpen(true)} onChanged={() => void account.reload()} />
        </div>
        {loginOpen ? (
          <LoginModal tx={tx} onClose={() => setLoginOpen(false)} onDone={() => { setLoginOpen(false); setSubmitError(null); void account.reload(); }} />
        ) : null}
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
                <GlyphBadges names={["video"]} />
                <strong>{file?.name ?? tx.dropTitle}</strong>
                <span>{file ? tx.dropChange : tx.dropFormats}</span>
              </label>

              <h2 className="autoedit-col-title autoedit-col-gap">② {tx.colTrim}</h2>
              <div className="autoedit-source-pick autoedit-trim-pick" role="radiogroup" aria-label={tx.colTrim}>
                {TRIM_MODES.map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={trim === value}
                    className={trim === value ? "selected" : ""}
                    onClick={() => setTrim(value)}
                  >
                    <Glyph name={TRIM_GLYPH[value]} size={15} />
                    {tx.trims[value]}
                  </button>
                ))}
              </div>
              <h2 className="autoedit-col-title autoedit-col-gap">③ {tx.colPreset}</h2>
              {current ? (
                <button type="button" className="autoedit-pick selected autoedit-pick-current" onClick={() => setPickingPreset(true)}>
                  {current.cover ? <img src={engineUrl(current.cover)} alt="" /> : <div className="autoedit-pick-ph" />}
                  <div>
                    <strong>{current.title}</strong>
                    <span>{current.tags.join(" · ")}</span>
                  </div>
                  <em className="autoedit-pick-switch">{tx.switchPreset}</em>
                </button>
              ) : presets.error ? null : (
                <SkeletonBlock className="autoedit-skel-pick" />
              )}
              <h2 className="autoedit-col-title autoedit-col-gap">④ {tx.colMaterials}</h2>
              <div className="autoedit-source-pick" role="radiogroup" aria-label={tx.colMaterials}>
                {MATERIAL_SOURCES.map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={source === value}
                    className={source === value ? "selected" : ""}
                    onClick={() => setSource(value)}
                  >
                    <Glyph name={SOURCE_GLYPH[value]} size={15} />
                    {tx.sources[value]}
                  </button>
                ))}
              </div>
              <p className="dest-row-meta autoedit-source-hint">{tx.sourceHints[source]}</p>
              {source === "mine" ? (
                <select
                  className="autoedit-input autoedit-source-folder"
                  value={materialFolder}
                  onChange={(event) => setMaterialFolder(event.currentTarget.value)}
                >
                  <option value="">{tx.allMaterials}</option>
                  {(folders.data ?? []).map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}（{f.count}）
                    </option>
                  ))}
                </select>
              ) : null}
              <h2 className="autoedit-col-title autoedit-col-gap">⑤ {tx.colHook}</h2>
              <div className="autoedit-source-pick autoedit-hook-pick" role="radiogroup" aria-label={tx.colHook}>
                {hookChoices.map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={hook === value}
                    className={hook === value ? "selected" : ""}
                    onClick={() => setHook(value)}
                  >
                    <Glyph name={hookGlyph(value)} size={15} />
                    {tx.hooks[value]}
                  </button>
                ))}
              </div>
              <h2 className="autoedit-col-title autoedit-col-gap">⑥ {tx.colOutput}</h2>
              <div className="autoedit-source-pick autoedit-output-pick" role="radiogroup" aria-label={tx.colOutput}>
                {OUTPUT_MODES.map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={output === value}
                    className={output === value ? "selected" : ""}
                    onClick={() => setOutput(value)}
                  >
                    <Glyph name={OUTPUT_GLYPH[value]} size={15} />
                    {tx.outputModes[value]}
                  </button>
                ))}
              </div>
              <p className="dest-row-meta autoedit-source-hint">{tx.outputHints[output]}</p>
              <h2 className="autoedit-col-title autoedit-col-gap">⑦ {tx.colBgm}</h2>
              <div className="autoedit-source-pick autoedit-bgm-pick" role="radiogroup" aria-label={tx.colBgm}>
                {BGM_MODES.map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={bgm === value}
                    className={bgm === value ? "selected" : ""}
                    onClick={() => setBgm(value)}
                  >
                    <Glyph name={BGM_GLYPH[value]} size={15} />
                    {tx.bgms[value]}
                  </button>
                ))}
              </div>
            </div>
            <Button
              variant="primary"
              className="autoedit-start-btn"
              disabled={!canStart}
              title={!file || !preset ? tx.startNeeds : undefined}
              onClick={() => void start()}
            >
              <IconSparkles size={14} aria-hidden /> {busy ?? tx.start}
            </Button>
            {submitError ? <p className="autoedit-error">{submitError}</p> : null}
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
      {pickingPreset && presets.data ? (
        <PresetPickModal
          presets={presets.data}
          current={preset}
          tx={tx}
          onPick={(id) => {
            setPreset(id);
            setPickingPreset(false);
          }}
          onClose={() => setPickingPreset(false)}
        />
      ) : null}
    </div>
  );
}

function PresetPickModal({ presets, current, tx, onPick, onClose }: {
  presets: PresetSummary[];
  current: string | null;
  tx: AutoeditText;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  useEscape(onClose);
  return (
    <div className="autoedit-modal-backdrop" onClick={onClose} role="presentation">
      <div className="autoedit-dialog autoedit-preset-dialog" onClick={(event) => event.stopPropagation()} role="dialog" aria-label={tx.choosePreset}>
        <div className="autoedit-dialog-head">
          <strong>{tx.choosePreset}</strong>
          <button type="button" className="autoedit-icon-btn" onClick={onClose} aria-label="close">
            <IconClose size={14} aria-hidden />
          </button>
        </div>
        <div className="autoedit-dialog-body">
          <div className="autoedit-preset-choices">
            {presets.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`autoedit-preset-choice ${current === p.id ? "selected" : ""}`}
                aria-pressed={current === p.id}
                onClick={() => onPick(p.id)}
              >
                {p.cover ? <img src={engineUrl(p.cover)} alt="" /> : <div className="autoedit-pick-ph" />}
                <span className="autoedit-preset-choice-text">
                  <strong>{p.title}</strong>
                  <span>{p.tags.join(" · ")}</span>
                  <em>
                    {p.official ? `${tx.official} · ` : ""}
                    {p.sampleCount} {tx.effects}
                  </em>
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function JobCard({ job, tx, onFailedDetail, onPlay, onPublish, onChanged }: {
  job: JobSummary;
  tx: AutoeditText;
  onFailedDetail: () => void;
  onPlay: () => void;
  onPublish: () => void;
  onChanged: () => void;
}) {
  const done = job.status === "done";
  const failed = job.status === "failed";
  const review = job.status === "review";
  const [confirming, setConfirming] = useState(false);
  const [restartAsk, setRestartAsk] = useState(false);   // 剪映开着、草稿比它新：第二次点击才重启剪映
  const [note, setNote] = useState<string | null>(null);
  const act = async (fn: () => Promise<unknown>, okNote?: string) => {
    try {
      await fn();
      if (okNote) setNote(okNote);
      onChanged();
    } catch (err) {
      setNote(err instanceof Error ? err.message : String(err));
    }
  };
  return (
    <div className={`autoedit-job ${job.status}`} onMouseLeave={() => { setConfirming(false); setRestartAsk(false); setNote(null); }}>
      <div className="autoedit-job-thumb">
        {job.thumb ? <img src={engineUrl(job.thumb)} alt="" /> : <IconVideo size={22} aria-hidden />}
        <span className={`autoedit-chip ${job.status}`}>
          {job.status === "done" && !job.video ? tx.draftOnly : (tx.status[job.status] ?? job.status)}
        </span>
        {job.duration ? <span className="autoedit-job-dur">{job.duration}{tx.seconds}</span> : null}
        {!done && !failed && !review ? (
          <div className="autoedit-job-progress" aria-label={`${Math.round(job.progress * 100)}%`}>
            <strong>{Math.round(job.progress * 100)}%</strong>
            <div className="autoedit-progress">
              <div style={{ width: `${Math.round(job.progress * 100)}%` }} />
            </div>
            <span>{job.stage}</span>
          </div>
        ) : null}
        {done || failed || review ? (
          <div className="autoedit-job-actions">
            {review ? (
              <button type="button" className="autoedit-act primary" onClick={onFailedDetail}>
                <IconListChecks size={14} aria-hidden /> {tx.reviewStoryboard}
              </button>
            ) : done ? (
              <>
                {job.video ? (
                  <>
                    <button type="button" className="autoedit-act primary" onClick={onPlay}>
                      <IconPlay size={14} aria-hidden /> {tx.play}
                    </button>
                    <button type="button" className="autoedit-act" onClick={() => void act(() => downloadJob(job.id), tx.downloaded)}>
                      <IconDownload size={14} aria-hidden /> {tx.download}
                    </button>
                  </>
                ) : null}
                <button
                  type="button"
                  className={`autoedit-act ${job.video ? "" : "primary"} ${restartAsk ? "confirming" : ""}`}
                  disabled={!job.drafts.length}
                  title={job.drafts.length ? job.drafts[job.drafts.length - 1] : tx.jobDraftsNone}
                  onClick={() =>
                    void act(async () => {
                      const res = await openJianying(job.id, restartAsk);
                      setRestartAsk(Boolean(res.needsRestart));
                      setNote(res.needsRestart ? tx.jianyingNeedsRestart : tx.openedJianying);
                    })
                  }
                >
                  <IconExternal size={14} aria-hidden /> {restartAsk ? tx.restartJianying : tx.openJianying}
                </button>
                <button type="button" className="autoedit-act" onClick={onPublish}>
                  <IconImage size={14} aria-hidden /> {tx.publish}
                </button>
              </>
            ) : job.creditsError ? (
              <button type="button" className="autoedit-act primary" title={job.creditsError.error} onClick={() => openExternal(job.creditsError?.rechargeUrl)}>
                {tx.creditsShort} · {tx.recharge}
              </button>
            ) : (
              <button type="button" className="autoedit-act primary" onClick={onFailedDetail}>
                {tx.viewReason}
              </button>
            )}
            <button
              type="button"
              className={`autoedit-act danger ${confirming ? "confirming" : ""}`}
              onClick={() => (confirming ? void act(() => deleteJob(job.id)) : setConfirming(true))}
            >
              <IconTrash size={14} aria-hidden /> {confirming ? tx.confirmDelete : tx.delete}
            </button>
            {note ? <span className="autoedit-act-note">{note}</span> : null}
          </div>
        ) : null}
      </div>
      <div className="autoedit-job-body">
        <strong className="autoedit-job-title">{job.title}</strong>
        {job.credits?.total ? (
          <span className="autoedit-job-credits">{tx.spent} {job.credits.total.toLocaleString()} {tx.credits}</span>
        ) : null}
      </div>
    </div>
  );
}

const clock = (t: number | null) => (t == null ? "-" : `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`);

/** 分镜确认：渲染前看每段用什么组件、配什么素材；可删一段、换外观，确认后才渲染。 */
function StoryboardView({ jobId, scenes, tx, onDone }: {
  jobId: string;
  scenes: StoryboardScene[];
  tx: AutoeditText;
  onDone: () => void;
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
        <div className="autoedit-storyboard-actions">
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
        </div>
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
            <div className="autoedit-sb-tools">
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
            </div>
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
  const job = useEngine<JobDetail>(`/api/jobs/${encodeURIComponent(id)}`);
  const d = job.data;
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
            <p className="autoedit-error">{d.error}</p>
            {d.log ? (
              <details className="autoedit-review">
                <summary>{tx.jobLog}</summary>
                <pre>{d.log}</pre>
              </details>
            ) : null}
          </Panel>
        ) : null}
        {d && d.status === "review" ? (
          <StoryboardView jobId={id} scenes={d.storyboard ?? []} tx={tx} onDone={onBack} />
        ) : null}
        {d && d.status !== "failed" && d.status !== "review" ? (
          <div className="autoedit-job-detail">
            <div className="autoedit-player">
              {d.video ? <video src={engineUrl(d.video)} controls preload="metadata" /> : null}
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
