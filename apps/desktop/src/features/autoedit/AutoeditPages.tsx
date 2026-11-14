// Autoedit pages: Smart edit (setup column: video + preset | tiled portrait job cards) and Presets (grid → detail).
// Data comes from the local editing engine (engine.ts); nothing here touches the filesystem directly.
import { useState } from "react";
import { Button, Panel } from "../../components/ui";
import {
  IconChevronLeft,
  IconClose,
  IconDownload,
  IconExternal,
  IconPalette,
  IconPlay,
  IconRefresh,
  IconSparkles,
  IconTrash,
  IconVideo,
  IconVolume,
} from "../../components/icons";
import {
  createExtraction,
  createJob,
  deleteJob,
  downloadJob,
  openJianying,
  engineUrl,
  uploadVideo,
  useEngine,
  type JobDetail,
  type JobSummary,
  type PresetDetail,
  type PresetSummary,
  type ExtractionJob,
} from "./engine";
import { useAutoeditText, type AutoeditText } from "./text";
import "./autoedit.css";

function EngineDown({ tx, onRetry }: { tx: AutoeditText; onRetry: () => void }) {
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

export function EditPage() {
  const tx = useAutoeditText();
  const presets = useEngine<PresetSummary[]>("/api/presets");
  const jobs = useEngine<JobSummary[]>("/api/jobs", 4000);
  const [preset, setPreset] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const canStart = Boolean(file && preset && !busy && !presets.error);
  const start = async () => {
    if (!file || !preset) return;
    setSubmitError(null);
    try {
      setBusy(`${tx.uploading} 0%`);
      const upload = await uploadVideo(file, (ratio) => setBusy(`${tx.uploading} ${Math.round(ratio * 100)}%`));
      setBusy(tx.submitting);
      await createJob({ upload, preset, title: file.name.replace(/\.[^.]+$/, "") });
      setFile(null);
      void jobs.reload();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  };
  const [openJob, setOpenJob] = useState<string | null>(null);
  const [playing, setPlaying] = useState<JobSummary | null>(null);
  const presetTitle = (id: string) => presets.data?.find((p) => p.id === id)?.title ?? id;

  if (openJob) {
    return <JobDetailView id={openJob} tx={tx} presetTitle={presetTitle} onBack={() => setOpenJob(null)} />;
  }
  const engineDown = presets.error && jobs.error;
  return (
    <div className="route-scroll">
      <div className="page-frame autoedit-frame-wide">
        <div className="page-header">
          <div>
            <h1 className="page-title">{tx.editTitle}</h1>
            <p className="dest-row-meta">{tx.editDesc}</p>
          </div>
        </div>
        {engineDown ? <EngineDown tx={tx} onRetry={() => { void presets.reload(); void jobs.reload(); }} /> : null}

        <div className="autoedit-columns">
          <section className="autoedit-col autoedit-setup">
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
              <IconVideo size={26} aria-hidden />
              <strong>{file?.name ?? tx.dropHint}</strong>
              <span>{tx.dropFormats}</span>
            </label>

            <h2 className="autoedit-col-title autoedit-col-gap">② {tx.colPreset}</h2>
            <div className="autoedit-preset-pick autoedit-scroll">
              {(presets.data ?? []).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`autoedit-pick ${preset === p.id ? "selected" : ""}`}
                  aria-pressed={preset === p.id}
                  onClick={() => setPreset(p.id)}
                >
                  {p.cover ? <img src={engineUrl(p.cover)} alt="" /> : <div className="autoedit-pick-ph" />}
                  <div>
                    <strong>{p.title}</strong>
                    <span>{p.tags.join(" · ")}</span>
                  </div>
                </button>
              ))}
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
          </section>

          <section className="autoedit-col autoedit-jobs">
            <h2 className="autoedit-col-title">{tx.colJobs}</h2>
            {jobs.data && jobs.data.length === 0 ? <p className="dest-row-meta">{tx.jobsEmpty}</p> : null}
            <div className="autoedit-job-list">
              {(jobs.data ?? []).map((job) => (
                <JobCard
                  key={job.id}
                  job={job}
                  tx={tx}
                  onFailedDetail={() => setOpenJob(job.id)}
                  onPlay={() => setPlaying(job)}
                  onChanged={() => void jobs.reload()}
                />
              ))}
            </div>
          </section>
        </div>
      </div>
      {playing ? <PlayModal job={playing} onClose={() => setPlaying(null)} /> : null}
    </div>
  );
}

function JobCard({ job, tx, onFailedDetail, onPlay, onChanged }: {
  job: JobSummary;
  tx: AutoeditText;
  onFailedDetail: () => void;
  onPlay: () => void;
  onChanged: () => void;
}) {
  const done = job.status === "done";
  const failed = job.status === "failed";
  const [confirming, setConfirming] = useState(false);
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
    <div className={`autoedit-job ${job.status}`} onMouseLeave={() => { setConfirming(false); setNote(null); }}>
      <div className="autoedit-job-thumb">
        {job.thumb ? <img src={engineUrl(job.thumb)} alt="" /> : <IconVideo size={22} aria-hidden />}
        <span className={`autoedit-chip ${job.status}`}>{tx.status[job.status] ?? job.status}</span>
        {job.duration ? <span className="autoedit-job-dur">{job.duration}{tx.seconds}</span> : null}
        {!done && !failed ? (
          <div className="autoedit-job-progress" aria-label={`${Math.round(job.progress * 100)}%`}>
            <strong>{Math.round(job.progress * 100)}%</strong>
            <div className="autoedit-progress">
              <div style={{ width: `${Math.round(job.progress * 100)}%` }} />
            </div>
            <span>{job.stage}</span>
          </div>
        ) : null}
        {done || failed ? (
          <div className="autoedit-job-actions">
            {done ? (
              <>
                <button type="button" className="autoedit-act primary" onClick={onPlay}>
                  <IconPlay size={14} aria-hidden /> {tx.play}
                </button>
                <button type="button" className="autoedit-act" onClick={() => void act(() => downloadJob(job.id), tx.downloaded)}>
                  <IconDownload size={14} aria-hidden /> {tx.download}
                </button>
                <button
                  type="button"
                  className="autoedit-act"
                  disabled={!job.drafts.length}
                  title={job.drafts.length ? job.drafts[job.drafts.length - 1] : tx.jobDraftsNone}
                  onClick={() => void act(() => openJianying(), tx.openedJianying)}
                >
                  <IconExternal size={14} aria-hidden /> {tx.openJianying}
                </button>
              </>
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
      </div>
    </div>
  );
}

function PlayModal({ job, onClose }: { job: JobSummary; onClose: () => void }) {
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
        {d && d.status !== "failed" ? (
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

// ---------------------------------------------------------------- Presets

/** Effect sample: plays muted on loop; click toggles sound. Falls back to the still when there is no clip. */
function SampleVideo({ src, poster, label }: { src: string; poster?: string; label: string }) {
  const [muted, setMuted] = useState(true);
  if (!src) return <img src={poster} alt={label} loading="lazy" />;
  return (
    <button type="button" className="autoedit-sample-video" onClick={() => setMuted((m) => !m)} aria-label={label}>
      <video src={src} poster={poster} muted={muted} autoPlay loop playsInline preload="metadata" />
      <span className={`autoedit-sample-sound ${muted ? "muted" : ""}`}>
        <IconVolume size={13} aria-hidden />
      </span>
    </button>
  );
}

export function PresetsPage() {
  const tx = useAutoeditText();
  const presets = useEngine<PresetSummary[]>("/api/presets", 6000);
  const extractions = useEngine<ExtractionJob[]>("/api/extractions", 3000);
  const [open, setOpen] = useState<string | null>(null);
  if (open) return <PresetDetailView id={open} tx={tx} onBack={() => setOpen(null)} />;
  const pending = (extractions.data ?? []).filter((j) => j.status !== "done");
  return (
    <div className="route-scroll">
      <div className="page-frame autoedit-frame-wide">
        <div className="page-header">
          <div>
            <h1 className="page-title">{tx.presetsTitle}</h1>
            <p className="dest-row-meta">{tx.presetsDesc}</p>
          </div>
        </div>
        {presets.error ? <EngineDown tx={tx} onRetry={() => void presets.reload()} /> : null}
        <div className="autoedit-preset-grid">
          {(presets.data ?? []).map((p) => (
            <button key={p.id} type="button" className="autoedit-preset-tile" onClick={() => setOpen(p.id)}>
              {p.cover ? <img src={engineUrl(p.cover)} alt="" /> : <div className="autoedit-pick-ph" />}
              <div className="autoedit-preset-tile-body">
                <div className="autoedit-preset-head">
                  <IconPalette size={15} aria-hidden />
                  <strong>{p.title}</strong>
                  <span className={`autoedit-badge ${p.official ? "" : "muted"}`}>{p.official ? tx.official : tx.mine}</span>
                </div>
                <p className="dest-row-meta">{p.summary}</p>
                <div className="autoedit-tags">
                  {p.tags.map((tag) => (
                    <span key={tag}>{tag}</span>
                  ))}
                  <span>
                    {p.sampleCount} {tx.effects}
                  </span>
                </div>
              </div>
            </button>
          ))}
          {pending.map((j) => (
            <ExtractionTile key={j.id} job={j} tx={tx} />
          ))}
          <ExtractForm tx={tx} onSubmitted={() => void extractions.reload()} />
        </div>
      </div>
    </div>
  );
}

function ExtractionTile({ job, tx }: { job: ExtractionJob; tx: AutoeditText }) {
  const failed = job.status === "failed";
  return (
    <div className={`autoedit-preset-tile autoedit-extracting ${failed ? "failed" : ""}`}>
      <div className="autoedit-job-thumb autoedit-extract-thumb">
        {job.thumb ? <img src={engineUrl(job.thumb)} alt="" /> : <IconVideo size={18} aria-hidden />}
        {!failed ? (
          <div className="autoedit-job-progress">
            <strong>{Math.round(job.progress * 100)}%</strong>
            <div className="autoedit-progress">
              <div style={{ width: `${Math.round(job.progress * 100)}%` }} />
            </div>
          </div>
        ) : null}
      </div>
      <div className="autoedit-preset-tile-body">
        <div className="autoedit-preset-head">
          <IconSparkles size={15} aria-hidden />
          <strong>{job.title}</strong>
          <span className={`autoedit-chip ${job.status}`}>
            {job.status === "running" ? tx.extracting : (tx.status[job.status] ?? job.status)}
          </span>
        </div>
        <p className="dest-row-meta">{failed ? job.error : job.stage}</p>
        {failed && job.log ? (
          <details className="autoedit-review">
            <summary>{tx.jobLog}</summary>
            <pre>{job.log}</pre>
          </details>
        ) : null}
      </div>
    </div>
  );
}

function ExtractForm({ tx, onSubmitted }: { tx: AutoeditText; onSubmitted: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ready = Boolean((file || url.trim()) && !busy);
  const submit = async () => {
    setError(null);
    try {
      let upload: string | undefined;
      if (file) {
        setBusy(`${tx.uploading} 0%`);
        upload = await uploadVideo(file, (r) => setBusy(`${tx.uploading} ${Math.round(r * 100)}%`));
      }
      setBusy(tx.submitting);
      await createExtraction({ upload, url: file ? undefined : url.trim(), name: name.trim() || undefined });
      setFile(null);
      setUrl("");
      setName("");
      onSubmitted();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="autoedit-preset-tile autoedit-extract">
      <div className="autoedit-preset-tile-body autoedit-extract-form">
        <div className="autoedit-preset-head">
          <IconSparkles size={15} aria-hidden />
          <strong>{tx.extract}</strong>
        </div>
        <p className="dest-row-meta">{tx.extractHint}</p>
        <label
          className={`autoedit-drop autoedit-drop-small ${file ? "has-file" : ""}`}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            const dropped = event.dataTransfer.files?.[0];
            if (dropped && dropped.type.startsWith("video/")) setFile(dropped);
          }}
        >
          <input
            type="file"
            accept="video/*"
            hidden
            onChange={(event) => {
              setFile(event.currentTarget.files?.[0] ?? null);
              event.currentTarget.value = "";
            }}
          />
          <IconVideo size={18} aria-hidden />
          <span>{file?.name ?? tx.extractDrop}</span>
        </label>
        <input
          className="autoedit-input"
          placeholder={tx.extractLink}
          value={url}
          disabled={Boolean(file)}
          onChange={(event) => setUrl(event.currentTarget.value)}
        />
        <input
          className="autoedit-input"
          placeholder={tx.extractName}
          value={name}
          onChange={(event) => setName(event.currentTarget.value)}
        />
        <Button variant="primary" className="autoedit-start-btn" disabled={!ready} onClick={() => void submit()}>
          <IconSparkles size={14} aria-hidden /> {busy ?? tx.extractStart}
        </Button>
        {error ? <p className="autoedit-error">{error}</p> : null}
      </div>
    </div>
  );
}

function PresetDetailView({ id, tx, onBack }: { id: string; tx: AutoeditText; onBack: () => void }) {
  const preset = useEngine<PresetDetail>(`/api/presets/${encodeURIComponent(id)}`);
  const p = preset.data;
  return (
    <div className="route-scroll">
      <div className="page-frame autoedit-frame-wide">
        <div className="page-header">
          <div>
            <button type="button" className="autoedit-back" onClick={onBack}>
              <IconChevronLeft size={14} aria-hidden /> {tx.back}
            </button>
            <h1 className="page-title">{p?.title ?? id}</h1>
            <p className="dest-row-meta">{p?.summary}</p>
          </div>
        </div>
        {preset.error ? <EngineDown tx={tx} onRetry={() => void preset.reload()} /> : null}
        {p ? (
          <>
            <h2 className="autoedit-step">
              {tx.presetEffects} · {p.samples.length}
            </h2>
            <div className="autoedit-sample-grid">
              {p.samples.map((s) => (
                <figure key={s.key} className="autoedit-sample">
                  <SampleVideo src={engineUrl(s.video) ?? ""} poster={engineUrl(s.image)} label={s.name} />
                  <figcaption>
                    <strong>{s.name}</strong>
                    <span>{s.desc}</span>
                    <em>
                      {tx.sampleFrom} {s.from}
                    </em>
                  </figcaption>
                </figure>
              ))}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
