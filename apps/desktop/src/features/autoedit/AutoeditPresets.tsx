// Presets module. Two tabs:
// - 预设 (presets): a base look (serif / default / kepu: fonts, captions, JianYing export) plus one list of effects.
// - 动效 (effects): the whole effect library as one list, filtered by tags (category, style, source video).
//   Decomposing a reference video merges its effects into this list under a “参考 · <video>” source tag.
// Official presets and effects are read-only. Effect samples play only while hovered.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button, Select, SegmentedControl } from "../../components/ui";
import {
  IconCheck,
  IconChevronLeft,
  IconClose,
  IconPalette,
  IconPencil,
  IconPlay,
  IconPlus,
  IconSparkles,
  IconTrash,
  IconVideo,
  IconVolume,
} from "../../components/icons";
import {
  createExtraction,
  createPreset,
  deleteEffect,
  deletePreset,
  engineUrl,
  requestBreakdown,
  setPresetCaption,
  updatePreset,
  uploadVideo,
  useEngine,
  useEscape,
  type BaseStyle,
  type BreakdownRequest,
  type EngineHealth,
  type CaptionInfo,
  type CaptionLook,
  type EffectItem,
  type ExtractionJob,
  type PresetDetail,
  type PresetSummary,
} from "./engine";
import { EngineDown } from "./AutoeditPages";
import { engineFetch } from "./engine-client";
import { useAutoeditText, type AutoeditText } from "./text";
import { useHubTabs } from "./hubs";
import { GlyphBadges } from "./Glyphs";
import { SkeletonGrid } from "./Skeleton";
import "./autoedit.css";

type Tab = "presets" | "effects";

interface EditorState {
  id?: string;
  title: string;
  base: BaseStyle;
  effects: string[];
}

const CATEGORIES = ["开场", "关键词", "章节", "数据", "讲解", "画面", "对比", "引语", "人物", "情绪"];
const STYLES = ["财经", "衬线", "科普", "AI博主", "AI画面"];

const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** Clickable tile that can hold its own buttons (a <button> cannot nest buttons). */
function Tile({ className, onOpen, children }: { className?: string; onOpen: () => void; children: ReactNode }) {
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      onOpen();
    }
  };
  return (
    <div className={`autoedit-preset-tile ${className ?? ""}`} role="button" tabIndex={0} onClick={onOpen} onKeyDown={onKey}>
      {children}
    </div>
  );
}

/** Edit / delete buttons in a tile's corner. Delete asks once more before it runs. */
function TileActions({ tx, onEdit, onDelete }: { tx: AutoeditText; onEdit?: () => void; onDelete: () => Promise<unknown> }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div
      className="autoedit-tile-actions"
      onClick={(event) => event.stopPropagation()}
      onMouseLeave={() => setConfirming(false)}
      role="presentation"
    >
      {onEdit ? (
        <button type="button" className="autoedit-icon-btn" onClick={onEdit} aria-label={tx.edit} title={tx.edit}>
          <IconPencil size={14} aria-hidden />
        </button>
      ) : null}
      <button
        type="button"
        className={`autoedit-icon-btn danger ${confirming ? "confirming" : ""}`}
        aria-label={tx.delete}
        title={error ?? (confirming ? tx.confirmDelete : tx.delete)}
        onClick={() => {
          if (!confirming) return setConfirming(true);
          onDelete().catch((err: unknown) => setError(errorText(err)));
          setConfirming(false);
        }}
      >
        <IconTrash size={14} aria-hidden />
        {confirming ? <span>{tx.confirmDelete}</span> : null}
      </button>
    </div>
  );
}

/** Effect sample: a still until hovered; plays muted while hovered and rewinds on leave. Click toggles sound. */
function SampleVideo({ src, poster, label }: { src: string; poster?: string; label: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  const [playing, setPlaying] = useState(false);
  if (!src) return poster ? <img src={poster} alt={label} loading="lazy" /> : <div className="autoedit-pick-ph" />;
  const start = () => {
    setPlaying(true);
    void ref.current?.play().catch(() => setPlaying(false));
  };
  const stop = () => {
    setPlaying(false);
    const video = ref.current;
    if (video) {
      video.pause();
      video.currentTime = 0;
    }
  };
  return (
    <button
      type="button"
      className={`autoedit-sample-video ${playing ? "playing" : ""}`}
      onMouseEnter={start}
      onMouseLeave={stop}
      onFocus={start}
      onBlur={stop}
      onClick={() => setMuted((m) => !m)}
      aria-label={label}
    >
      <video ref={ref} src={src} poster={poster} muted={muted} loop playsInline preload="none" />
      <span className="autoedit-sample-hint">
        <IconPlay size={14} aria-hidden />
      </span>
      <span className={`autoedit-sample-sound ${muted ? "muted" : ""}`}>
        <IconVolume size={13} aria-hidden />
      </span>
    </button>
  );
}

function EffectCard({ effect, tx, onDelete }: { effect: EffectItem; tx: AutoeditText; onDelete?: () => Promise<unknown> }) {
  const [confirming, setConfirming] = useState(false);
  return (
    <figure className="autoedit-sample" onMouseLeave={() => setConfirming(false)}>
      <SampleVideo src={engineUrl(effect.video) ?? ""} poster={engineUrl(effect.image)} label={effect.name} />
      {effect.pending && !effect.video ? <span className="autoedit-sample-pending">{tx.samplePending}</span> : null}
      {onDelete ? (
        <button
          type="button"
          className={`autoedit-icon-btn danger autoedit-effect-remove ${confirming ? "confirming" : ""}`}
          aria-label={tx.deleteEffect}
          title={tx.deleteEffect}
          onClick={() => (confirming ? void onDelete() : setConfirming(true))}
        >
          <IconClose size={13} aria-hidden />
          {confirming ? <span>{tx.confirmDelete}</span> : null}
        </button>
      ) : null}
      <figcaption>
        <strong>{effect.name}</strong>
        <span title={effect.desc}>{effect.desc}</span>
      </figcaption>
    </figure>
  );
}

// ---------------------------------------------------------------- tag filter

interface Filter {
  category: string | null;
  style: string | null;
  source: string | null;
}

const NO_FILTER: Filter = { category: null, style: null, source: null };

function matches(e: EffectItem, f: Filter): boolean {
  return (!f.category || e.category === f.category) && (!f.style || e.styles.includes(f.style)) && (!f.source || e.sources.includes(f.source));
}

/** Chip rows for category and style plus a source picker; only tags that some effect carries are shown. */
function TagFilter({ effects, value, onChange, tx }: {
  effects: EffectItem[];
  value: Filter;
  onChange: (f: Filter) => void;
  tx: AutoeditText;
}) {
  const sources = useMemo(() => [...new Set(effects.flatMap((e) => e.sources))].sort(), [effects]);
  const row = (key: "category" | "style", options: string[]) => (
    <div className="autoedit-tag-filter-row">
      <button type="button" className={!value[key] ? "selected" : ""} onClick={() => onChange({ ...value, [key]: null })}>
        {tx.filterAll}
      </button>
      {options
        .filter((o) => effects.some((e) => (key === "category" ? e.category === o : e.styles.includes(o))))
        .map((o) => (
          <button key={o} type="button" className={value[key] === o ? "selected" : ""} onClick={() => onChange({ ...value, [key]: value[key] === o ? null : o })}>
            {o}
          </button>
        ))}
    </div>
  );
  return (
    <div className="autoedit-tag-filter">
      {row("category", CATEGORIES)}
      <div className="autoedit-tag-filter-line">
        {row("style", STYLES)}
        {sources.length ? (
          <Select aria-label={tx.filterSourceAll}
            className="autoedit-input autoedit-tag-source"
            value={value.source ?? ""}
            onChange={(event) => onChange({ ...value, source: event.currentTarget.value || null })}
          >
            <option value="">{tx.filterSourceAll}</option>
            {sources.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
        ) : null}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- page

/** Display name of a base look (style pack). */
function baseLabel(tx: AutoeditText, base: BaseStyle): string {
  return base === "serif" ? tx.baseSerif : base === "kepu" ? tx.baseKepu : tx.baseDefault;
}

export function PresetsPage() {
  const tx = useAutoeditText();
  const hubTabs = useHubTabs();
  const [tab, setTab] = useState<Tab>("presets");
  const presets = useEngine<PresetSummary[]>("/api/presets", 6000);
  const effects = useEngine<EffectItem[]>("/api/effects", 6000);
  const extractions = useEngine<ExtractionJob[]>("/api/extractions", 3000);
  const [openPreset, setOpenPreset] = useState<string | null>(null);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [extracting, setExtracting] = useState(false);
  const health = useEngine<EngineHealth>("/api/health");
  const officialOnly = health.data?.features?.localExtract === false;   // release build: no local decomposition
  const [filter, setFilter] = useState<Filter>(NO_FILTER);
  const reload = () => {
    void presets.reload();
    void effects.reload();
  };

  const modals = (
    <>
      {editor ? (
        <PresetEditor
          initial={editor}
          effects={effects.data ?? []}
          tx={tx}
          onClose={() => setEditor(null)}
          onSaved={(id) => {
            setEditor(null);
            reload();
            setTab("presets");
            setOpenPreset(id);
          }}
        />
      ) : null}
      {extracting && officialOnly ? <BreakdownModal tx={tx} onClose={() => setExtracting(false)} /> : null}
      {extracting && !officialOnly ? (
        <ExtractModal
          tx={tx}
          onClose={() => setExtracting(false)}
          onSubmitted={() => {
            setExtracting(false);
            setTab("effects");
            void extractions.reload();
          }}
        />
      ) : null}
    </>
  );

  if (openPreset) {
    return (
      <>
        <PresetDetailView
          id={openPreset}
          tx={tx}
          onBack={() => setOpenPreset(null)}
          onEdit={(p) => setEditor({ id: p.id, title: p.title, base: p.base, effects: p.effectIds })}
          onDeleted={() => {
            setOpenPreset(null);
            reload();
          }}
        />
        {modals}
      </>
    );
  }

  const unfinished = (extractions.data ?? []).filter((j) => j.status !== "done");
  const shown = (effects.data ?? []).filter((e) => matches(e, filter));
  const engineError = presets.error ?? effects.error;
  return (
    <div className="route-scroll">
      <div className="page-frame autoedit-frame-wide">
        <div className={`page-header autoedit-page-head ${hubTabs ? "in-hub" : ""}`}>
          {hubTabs ?? <h1 className="page-title">{tx.presetsTitle}</h1>}
          {tab === "presets" ? (
            <Button variant="primary" onClick={() => setEditor({ title: "", base: "serif", effects: [] })}>
              <IconPlus size={14} aria-hidden /> {tx.addPreset}
            </Button>
          ) : (
            <Button variant="primary" onClick={() => setExtracting(true)}>
              <IconSparkles size={14} aria-hidden /> {officialOnly ? tx.requestBreakdown : tx.extractVideo}
            </Button>
          )}
        </div>
        <SegmentedControl<Tab>
          value={tab}
          onChange={setTab}
          role="tablist"
          label={tx.presetsTitle}
          className="autoedit-tabs settings-segment-contrast"
          options={[
            { value: "presets", label: `${tx.tabPresets} ${presets.data?.length ?? ""}` },
            { value: "effects", label: `${tx.tabGroups} ${effects.data?.length ?? ""}` },
          ]}
        />
        {engineError ? <EngineDown tx={tx} onRetry={reload} /> : null}
        {!engineError && !(tab === "presets" ? presets.data : effects.data) ? (
          <SkeletonGrid count={6} gridClass="autoedit-preset-grid" cardClass="autoedit-skel-tile" />
        ) : null}
        {tab === "presets" ? (
          <div className="autoedit-preset-grid">
            {(presets.data ?? []).map((p) => (
              <Tile key={p.id} onOpen={() => setOpenPreset(p.id)}>
                {p.cover ? <img src={engineUrl(p.cover)} alt="" /> : <div className="autoedit-pick-ph" />}
                <div className="autoedit-preset-tile-body">
                  <div className="autoedit-preset-head">
                    <IconPalette size={15} aria-hidden />
                    <strong>{p.title}</strong>
                    <span className={`autoedit-badge ${p.official ? "" : "muted"}`}>{p.official ? tx.official : tx.mine}</span>
                  </div>
                  <p className="dest-row-meta">{p.summary}</p>
                  <p className="dest-row-meta">
                    {baseLabel(tx, p.base)} · {p.sampleCount} {tx.effects}
                  </p>
                </div>
                {!p.official ? (
                  <TileActions
                    tx={tx}
                    onEdit={() => setEditor({ id: p.id, title: p.title, base: p.base, effects: p.effectIds })}
                    onDelete={() => deletePreset(p.id).then(reload)}
                  />
                ) : null}
              </Tile>
            ))}
          </div>
        ) : effects.data ? (
          <>
            {unfinished.length ? (
              <div className="autoedit-preset-grid autoedit-extract-row">
                {unfinished.map((j) => (
                  <ExtractionTile key={j.id} job={j} tx={tx} onChanged={() => void extractions.reload()} />
                ))}
              </div>
            ) : null}
            <TagFilter effects={effects.data} value={filter} onChange={setFilter} tx={tx} />
            <div className="autoedit-sample-grid">
              {shown.map((e) => (
                <EffectCard key={e.id} effect={e} tx={tx} onDelete={e.official ? undefined : () => deleteEffect(e.id).then(reload)} />
              ))}
            </div>
            {!shown.length ? <p className="dest-row-meta">{tx.effectsEmpty}</p> : null}
          </>
        ) : null}
      </div>
      {modals}
    </div>
  );
}

// ---------------------------------------------------------------- extraction

function ExtractionTile({ job, tx, onChanged }: { job: ExtractionJob; tx: AutoeditText; onChanged: () => void }) {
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
      {failed ? (
        <TileActions
          tx={tx}
          onDelete={async () => {
            const res = await engineFetch(`http://127.0.0.1:47321/api/extractions/${encodeURIComponent(job.id)}`, { method: "DELETE" });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            onChanged();
          }}
        />
      ) : null}
    </div>
  );
}

function Modal({ title, onClose, children, footer, wide }: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer: ReactNode;
  wide?: boolean;
}) {
  useEscape(onClose);
  // Rendered into document.body so a wide dialog is not covered by the sidebar, which stacks above the page.
  return createPortal(
    <div className="autoedit-modal-backdrop" onClick={onClose} role="presentation">
      <div className={`autoedit-dialog ${wide ? "autoedit-dialog-wide" : ""}`} onClick={(event) => event.stopPropagation()} role="dialog" aria-label={title}>
        <div className="autoedit-dialog-head">
          <strong>{title}</strong>
          <button type="button" className="autoedit-icon-btn" onClick={onClose} aria-label="close">
            <IconClose size={14} aria-hidden />
          </button>
        </div>
        <div className="autoedit-dialog-body">{children}</div>
        <div className="autoedit-dialog-foot">{footer}</div>
      </div>
    </div>,
    document.body,
  );
}

function ExtractModal({ tx, onClose, onSubmitted }: { tx: AutoeditText; onClose: () => void; onSubmitted: () => void }) {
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
      onSubmitted();
    } catch (err) {
      setError(errorText(err));
      setBusy(null);
    }
  };
  return (
    <Modal
      title={tx.extractTitle}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{tx.cancel}</Button>
          <Button variant="primary" disabled={!ready} onClick={() => void submit()}>
            <IconSparkles size={14} aria-hidden /> {busy ?? tx.extractStart}
          </Button>
        </>
      }
    >
      <p className="dest-row-meta">{tx.extractHint}</p>
      <label
        className={`autoedit-drop autoedit-drop-compact ${file ? "has-file" : ""}`}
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
        <GlyphBadges names={["video", "link"]} />
        <strong>{file?.name ?? tx.extractDropTitle}</strong>
        <span>{file ? tx.dropChange : tx.extractDrop}</span>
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
      {error ? <p className="autoedit-error">{error}</p> : null}
    </Modal>
  );
}

function BreakdownModal({ tx, onClose }: { tx: AutoeditText; onClose: () => void }) {
  const mine = useEngine<BreakdownRequest[]>("/api/breakdown-requests");
  const [url, setUrl] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = /^https?:\/\/\S+$/.test(url.trim()) && !busy;
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await requestBreakdown({ url: url.trim(), note: note.trim() });
      setUrl("");
      setNote("");
      await mine.reload();
    } catch (err) {
      setError(errorText(err));
    }
    setBusy(false);
  };
  return (
    <Modal
      title={tx.requestBreakdown}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{tx.cancel}</Button>
          <Button variant="primary" disabled={!ready} onClick={() => void submit()}>
            <IconSparkles size={14} aria-hidden /> {tx.breakdownSubmit}
          </Button>
        </>
      }
    >
      <input className="autoedit-input" placeholder={tx.breakdownLink} value={url} onChange={(e) => setUrl(e.currentTarget.value)} />
      <input className="autoedit-input" placeholder={tx.breakdownNote} value={note} maxLength={500}
        onChange={(e) => setNote(e.currentTarget.value)} />
      {error ? <p className="autoedit-error">{error}</p> : null}
      {mine.data?.length ? (
        <div className="autoedit-breakdown-list">
          <span className="dest-row-meta">{tx.breakdownMine}</span>
          {mine.data.map((r) => (
            <div key={r.id} className="autoedit-breakdown-row" title={r.adminNote ?? undefined}>
              <span className="autoedit-breakdown-url">{r.url}</span>
              <span className={`autoedit-breakdown-status is-${r.status}`}>{tx.breakdownStatus[r.status] ?? r.status}</span>
            </div>
          ))}
        </div>
      ) : null}
    </Modal>
  );
}

// ---------------------------------------------------------------- preset editor

function PresetEditor({ initial, effects, tx, onClose, onSaved }: {
  initial: EditorState;
  effects: EffectItem[];
  tx: AutoeditText;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const [title, setTitle] = useState(initial.title);
  const [base, setBase] = useState<BaseStyle>(initial.base);
  const [picked, setPicked] = useState<string[]>(initial.effects);
  const [filter, setFilter] = useState<Filter>(NO_FILTER);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = Boolean(title.trim() && picked.length && !busy);
  const toggle = (id: string) => setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const body = { title: title.trim(), base, effects: picked };
      const saved = initial.id ? await updatePreset(initial.id, body) : await createPreset(body);
      onSaved(String(saved.id));
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };
  const shown = effects.filter((e) => matches(e, filter));
  return (
    <Modal
      title={initial.id ? tx.editPreset : tx.newPreset}
      onClose={onClose}
      wide
      footer={
        <>
          <span className="dest-row-meta autoedit-dialog-note">{picked.length ? `${picked.length} ${tx.groupsPicked}` : tx.pickGroupsHint}</span>
          <Button onClick={onClose}>{tx.cancel}</Button>
          <Button variant="primary" disabled={!ready} onClick={() => void save()}>
            {initial.id ? tx.save : tx.create}
          </Button>
        </>
      }
    >
      <label className="autoedit-field">
        <span>{tx.presetName}</span>
        <input
          className="autoedit-input"
          placeholder={tx.presetNamePh}
          value={title}
          maxLength={40}
          onChange={(event) => setTitle(event.currentTarget.value)}
        />
      </label>
      <div className="autoedit-field">
        <span>{tx.baseStyle}</span>
        <div className="autoedit-base-pick">
          {(["serif", "default", "kepu"] as const).map((b) => (
            <button key={b} type="button" className={base === b ? "selected" : ""} onClick={() => setBase(b)}>
              <strong>{baseLabel(tx, b)}</strong>
              <span>{b === "serif" ? tx.baseSerifHint : b === "kepu" ? tx.baseKepuHint : tx.baseDefaultHint}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="autoedit-field">
        <span>{tx.tabGroups}</span>
        <TagFilter effects={effects} value={filter} onChange={setFilter} tx={tx} />
        <div className="autoedit-effect-pick">
          {shown.map((e) => {
            const on = picked.includes(e.id);
            return (
              <button key={e.id} type="button" className={on ? "selected" : ""} onClick={() => toggle(e.id)} aria-pressed={on} title={e.desc}>
                {e.image ? <img src={engineUrl(e.image)} alt="" /> : <div className="autoedit-pick-ph" />}
                <span className="autoedit-effect-pick-name">{e.name}</span>
                <span className="autoedit-check">{on ? <IconCheck size={13} aria-hidden /> : null}</span>
              </button>
            );
          })}
        </div>
      </div>
      {error ? <p className="autoedit-error">{error}</p> : null}
    </Modal>
  );
}

// ---------------------------------------------------------------- details

function DetailHead({ tx, onBack, title, meta, actions }: {
  tx: AutoeditText;
  onBack: () => void;
  title: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="page-header autoedit-page-head">
      <div>
        <button type="button" className="autoedit-back" onClick={onBack}>
          <IconChevronLeft size={14} aria-hidden /> {tx.back}
        </button>
        <h1 className="page-title">{title}</h1>
        {meta ? <p className="dest-row-meta">{meta}</p> : null}
      </div>
      {actions ? <div className="autoedit-head-actions">{actions}</div> : null}
    </div>
  );
}

function ConfirmButton({ label, confirm, onConfirm }: { label: string; confirm: string; onConfirm: () => Promise<unknown> }) {
  const [armed, setArmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Button
      className={armed ? "autoedit-danger-armed" : ""}
      title={error ?? undefined}
      onMouseLeave={() => setArmed(false)}
      onClick={() => {
        if (!armed) return setArmed(true);
        onConfirm().catch((err: unknown) => setError(errorText(err)));
      }}
    >
      <IconTrash size={14} aria-hidden /> {armed ? confirm : label}
    </Button>
  );
}

function PresetDetailView({ id, tx, onBack, onEdit, onDeleted }: {
  id: string;
  tx: AutoeditText;
  onBack: () => void;
  onEdit: (p: PresetDetail) => void;
  onDeleted: () => void;
}) {
  const preset = useEngine<PresetDetail>(`/api/presets/${encodeURIComponent(id)}`, 6000);
  const p = preset.data;
  return (
    <div className="route-scroll">
      <div className="page-frame autoedit-frame-wide">
        <DetailHead
          tx={tx}
          onBack={onBack}
          title={p?.title ?? id}
          meta={p ? `${baseLabel(tx, p.base)} · ${p.sampleCount} ${tx.effects}` : null}
          actions={
            p && !p.official ? (
              <>
                <Button onClick={() => onEdit(p)}>
                  <IconPencil size={14} aria-hidden /> {tx.edit}
                </Button>
                <ConfirmButton label={tx.deletePreset} confirm={tx.confirmDelete} onConfirm={() => deletePreset(p.id).then(onDeleted)} />
              </>
            ) : null
          }
        />
        {preset.error ? <EngineDown tx={tx} onRetry={() => void preset.reload()} /> : null}
        {!p && !preset.error ? <SkeletonGrid count={6} gridClass="autoedit-sample-grid" cardClass="autoedit-skel-sample" /> : null}
        {p?.caption ? <CaptionPanel presetId={p.id} info={p.caption} tx={tx} /> : null}
        {p ? (
          <div className="autoedit-sample-grid">
            {p.effects.map((e) => (
              <EffectCard key={e.id} effect={e} tx={tx} />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- captions

const PREVIEW_H = 426;   // 9:16 preview, 240 px wide
const loadedFonts = new Set<string>();

function useCaptionFont(font: CaptionInfo["fonts"][number] | undefined): string {
  const family = font ? `nexcut-cap-${font.id}` : "sans-serif";
  useEffect(() => {
    if (!font || loadedFonts.has(font.id)) return;
    loadedFonts.add(font.id);
    const face = new FontFace(`nexcut-cap-${font.id}`, `url(${engineUrl(font.url)})`);
    face.load().then((f) => document.fonts.add(f)).catch(() => loadedFonts.delete(font.id));
  }, [font]);
  return family;
}

const hexAlpha = (hex: string, alpha: number) => `${hex}${Math.round(alpha * 255).toString(16).padStart(2, "0")}`;

/** Only the fields that differ from the preset as shipped. */
function captionDiff(value: CaptionLook, original: CaptionLook): Partial<CaptionLook> | null {
  const out: Partial<CaptionLook> = {};
  if (value.font !== original.font) out.font = value.font;
  if (value.size !== original.size) out.size = value.size;
  if (value.color !== original.color) out.color = value.color;
  if (value.y !== original.y) out.y = value.y;
  if (value.shadow !== original.shadow) out.shadow = value.shadow;
  if (value.stroke.width !== original.stroke.width || value.stroke.color !== original.stroke.color) out.stroke = value.stroke;
  if (value.background !== original.background || value.backgroundOpacity !== original.backgroundOpacity) {
    out.background = value.background;
    out.backgroundOpacity = value.backgroundOpacity;
  }
  return Object.keys(out).length ? out : null;
}

function CaptionPreview({ look, info, text }: { look: CaptionLook; info: CaptionInfo; text: string }) {
  const family = useCaptionFont(info.fonts.find((f) => f.id === look.font));
  const k = PREVIEW_H / 1920;
  const boxed = look.background !== "none";
  const line: CSSProperties = {
    fontFamily: `${family}, "PingFang SC", sans-serif`,
    fontSize: look.size * k,
    color: look.color,
    WebkitTextStroke: look.stroke.width ? `${look.stroke.width * k * 2}px ${look.stroke.color}` : undefined,
    paintOrder: "stroke fill",
    textShadow: look.shadow ? `0 ${2 * k}px ${8 * k}px rgba(0,0,0,0.6)` : undefined,
    background: boxed ? hexAlpha(look.background, look.backgroundOpacity) : undefined,
    padding: boxed ? `${14 * k}px ${28 * k}px` : undefined,
    borderRadius: boxed ? 18 * k : undefined,
  };
  return (
    <div className="autoedit-caption-preview">
      {info.previewImage ? <img src={engineUrl(info.previewImage)} alt="" /> : null}
      <div className="autoedit-caption-line" style={{ top: `${look.y * 100}%` }}>
        <span style={line}>{text}</span>
      </div>
    </div>
  );
}

function CaptionPanel({ presetId, info, tx }: { presetId: string; info: CaptionInfo; tx: AutoeditText }) {
  const [look, setLook] = useState<CaptionLook>(info.value);
  const [state, setState] = useState<"idle" | "saving" | "saved" | string>("idle");
  const saved = useRef(JSON.stringify(info.value));
  const set = (patch: Partial<CaptionLook>) => setLook((cur) => ({ ...cur, ...patch }));
  useEffect(() => {
    const key = JSON.stringify(look);
    if (key === saved.current) return;
    const timer = window.setTimeout(() => {
      setState("saving");
      setPresetCaption(presetId, captionDiff(look, info.original))
        .then(() => {
          saved.current = key;
          setState("saved");
        })
        .catch((err: unknown) => setState(errorText(err)));
    }, 600);
    return () => window.clearTimeout(timer);
  }, [look, presetId, info.original]);
  const dirty = captionDiff(look, info.original) !== null;
  return (
    <section className="autoedit-caption-panel">
      <CaptionPreview look={look} info={info} text={tx.captionSample} />
      <div className="autoedit-caption-controls">
        <div className="autoedit-caption-head">
          <h2>{tx.captionTitle}</h2>
          <span className="dest-row-meta">
            {state === "saved" ? tx.captionSaved : state === "idle" || state === "saving" ? "" : state}
          </span>
          {dirty ? (
            <Button onClick={() => setLook(info.original)}>{tx.captionReset}</Button>
          ) : null}
        </div>
        <label className="autoedit-caption-row">
          <span>{tx.captionFontPick}</span>
          <Select aria-label={tx.captionFontPick} className="autoedit-input" value={look.font} onChange={(e) => set({ font: e.currentTarget.value })}>
            {info.fonts.map((f) => (
              <option key={f.id} value={f.id}>{f.name}</option>
            ))}
          </Select>
        </label>
        <label className="autoedit-caption-row">
          <span>{tx.captionSize}</span>
          <input type="range" min={40} max={110} step={2} value={look.size} onChange={(e) => set({ size: Number(e.currentTarget.value) })} />
          <em>{look.size}</em>
        </label>
        <label className="autoedit-caption-row">
          <span>{tx.captionColor}</span>
          <input type="color" value={look.color} onChange={(e) => set({ color: e.currentTarget.value.toUpperCase() })} />
        </label>
        <label className="autoedit-caption-row">
          <span>{tx.captionStroke}</span>
          <input type="color" value={look.stroke.color} onChange={(e) => set({ stroke: { ...look.stroke, color: e.currentTarget.value.toUpperCase() } })} />
          <input type="range" min={0} max={8} step={0.5} value={look.stroke.width}
            onChange={(e) => set({ stroke: { ...look.stroke, width: Number(e.currentTarget.value) } })} />
          <em>{look.stroke.width}</em>
        </label>
        <label className="autoedit-caption-row">
          <span>{tx.captionBackground}</span>
          <input type="checkbox" checked={look.background !== "none"}
            onChange={(e) => set({ background: e.currentTarget.checked ? (info.original.background !== "none" ? info.original.background : "#16181D") : "none" })} />
          {look.background !== "none" ? (
            <>
              <input type="color" value={look.background} onChange={(e) => set({ background: e.currentTarget.value.toUpperCase() })} />
              <input type="range" min={0.2} max={1} step={0.05} value={look.backgroundOpacity}
                onChange={(e) => set({ backgroundOpacity: Number(e.currentTarget.value) })} />
            </>
          ) : null}
        </label>
        <label className="autoedit-caption-row">
          <span>{tx.captionPosition}</span>
          <input type="range" min={0.55} max={0.9} step={0.005} value={look.y} onChange={(e) => set({ y: Number(e.currentTarget.value) })} />
        </label>
        <label className="autoedit-caption-row">
          <span>{tx.captionShadow}</span>
          <input type="checkbox" checked={look.shadow} onChange={(e) => set({ shadow: e.currentTarget.checked })} />
        </label>
      </div>
    </section>
  );
}
