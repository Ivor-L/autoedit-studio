// Autoedit pages: Smart edit (setup column: video + preset | tiled portrait job cards) and Presets (grid → detail).
// Data comes from the local editing engine (engine.ts); nothing here touches the filesystem directly.
import { useState } from "react";
import { Button, Panel } from "../../components/ui";
import { IconChevronLeft, IconPalette, IconRefresh, IconSparkles, IconVideo } from "../../components/icons";
import {
  engineUrl,
  useEngine,
  type JobDetail,
  type JobSummary,
  type PresetDetail,
  type PresetSummary,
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
  const [file, setFile] = useState<string | null>(null);
  const [openJob, setOpenJob] = useState<string | null>(null);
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
            <label className={`autoedit-drop ${file ? "has-file" : ""}`}>
              <input
                type="file"
                accept="video/mp4,video/quicktime,video/*"
                hidden
                onChange={(event) => setFile(event.currentTarget.files?.[0]?.name ?? null)}
              />
              <IconVideo size={26} aria-hidden />
              <strong>{file ?? tx.dropHint}</strong>
              <span>{tx.dropFormats}</span>
            </label>

            <h2 className="autoedit-col-title autoedit-col-gap">② {tx.colPreset}</h2>
            <div className="autoedit-preset-pick">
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
            <div className="autoedit-start">
              <Button variant="primary" disabled title={!file || !preset ? tx.startNeeds : tx.startSoon}>
                <IconSparkles size={14} aria-hidden /> {tx.start}
              </Button>
              <p className="dest-row-meta">{!file || !preset ? tx.startNeeds : tx.startSoon}</p>
              <p className="dest-row-meta">{tx.outputs}</p>
            </div>
          </section>

          <section className="autoedit-jobs">
            <h2 className="autoedit-col-title">{tx.colJobs}</h2>
            {jobs.data && jobs.data.length === 0 ? <p className="dest-row-meta">{tx.jobsEmpty}</p> : null}
            <div className="autoedit-job-list">
              {(jobs.data ?? []).map((job) => (
                <JobCard key={job.id} job={job} tx={tx} presetTitle={presetTitle} onOpen={() => setOpenJob(job.id)} />
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function JobCard({ job, tx, presetTitle, onOpen }: {
  job: JobSummary;
  tx: AutoeditText;
  presetTitle: (id: string) => string;
  onOpen: () => void;
}) {
  const done = job.status === "done";
  return (
    <button
      type="button"
      className={`autoedit-job ${job.status}`}
      onClick={done ? onOpen : undefined}
      disabled={!done}
      aria-label={`${job.title} · ${tx.status[job.status] ?? job.status}`}
    >
      <div className="autoedit-job-thumb">
        {job.thumb ? <img src={engineUrl(job.thumb)} alt="" /> : <IconVideo size={22} aria-hidden />}
        <span className={`autoedit-chip ${job.status}`}>{tx.status[job.status] ?? job.status}</span>
        {job.duration ? <span className="autoedit-job-dur">{job.duration}{tx.seconds}</span> : null}
      </div>
      <div className="autoedit-job-body">
        <strong className="autoedit-job-title">{job.title}</strong>
        <span className="autoedit-job-meta">
          {presetTitle(job.style)} · {job.sceneCount} {tx.scenes}
        </span>
        <div className="autoedit-progress" aria-hidden>
          <div style={{ width: `${Math.round(job.progress * 100)}%` }} />
        </div>
        <span className="autoedit-job-meta">
          {job.stage} · {timeAgo(job.updatedAt)}
        </span>
      </div>
    </button>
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
        {d ? (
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

export function PresetsPage() {
  const tx = useAutoeditText();
  const presets = useEngine<PresetSummary[]>("/api/presets");
  const [open, setOpen] = useState<string | null>(null);
  if (open) return <PresetDetailView id={open} tx={tx} onBack={() => setOpen(null)} />;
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
                  {p.official ? <span className="autoedit-badge">{tx.official}</span> : null}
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
          <div className="autoedit-preset-tile autoedit-extract">
            <div className="autoedit-preset-tile-body">
              <div className="autoedit-preset-head">
                <IconSparkles size={15} aria-hidden />
                <strong>{tx.extract}</strong>
                <span className="autoedit-badge muted">{tx.comingSoon}</span>
              </div>
              <p className="dest-row-meta">{tx.extractHint}</p>
            </div>
          </div>
        </div>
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
            <div className="autoedit-preset-facts">
              <Panel className="page-card">
                <h2 className="autoedit-col-title">{tx.presetFonts}</h2>
                <p className="dest-row-meta">{p.font}</p>
                <h2 className="autoedit-col-title">{tx.presetPalette}</h2>
                <div className="autoedit-swatches">
                  {Object.entries(p.palette)
                    .filter(([, v]) => /^#|^rgba?\(/.test(v))
                    .map(([k, v]) => (
                      <span key={k} title={`${k} ${v}`}>
                        <i style={{ background: v }} />
                        {tx.paletteNames[k] ?? k}
                      </span>
                    ))}
                </div>
              </Panel>
              <Panel className="page-card">
                <h2 className="autoedit-col-title">{tx.presetJianying}</h2>
                <dl className="autoedit-facts">
                  <dt>{tx.captionFont}</dt>
                  <dd>{p.jianying.captionFont ?? "-"}</dd>
                  <dt>{tx.textFont}</dt>
                  <dd>{p.jianying.textFont ?? "-"}</dd>
                  <dt>{tx.animations}</dt>
                  <dd>{Object.entries(p.jianying.animations).map(([k, v]) => `${k} ${v}`).join(" · ") || "-"}</dd>
                  <dt>{tx.sfx}</dt>
                  <dd>{[...new Set(Object.values(p.jianying.sfx))].join(" · ") || "-"}</dd>
                </dl>
              </Panel>
            </div>
            <h2 className="autoedit-step">
              {tx.presetEffects} · {p.samples.length}
            </h2>
            <div className="autoedit-sample-grid">
              {p.samples.map((s) => (
                <figure key={s.key} className="autoedit-sample">
                  <img src={engineUrl(s.image)} alt={s.name} loading="lazy" />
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
