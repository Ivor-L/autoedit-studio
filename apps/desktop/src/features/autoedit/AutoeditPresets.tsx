// Presets module. Two tabs:
// - 预设 (presets): a base look (serif / default: fonts, captions, JianYing export) plus a list of effect groups.
// - 动效组 (effect groups): the effects decomposed from one reference video, or an official set.
// Official presets and groups are read-only. Effect samples play only while hovered.
import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Button, SegmentedControl } from "../../components/ui";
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
  deleteGroup,
  deletePreset,
  engineUrl,
  updateGroup,
  updatePreset,
  uploadVideo,
  useEngine,
  useEscape,
  type BaseStyle,
  type EffectItem,
  type ExtractionJob,
  type GroupDetail,
  type GroupSummary,
  type PresetDetail,
  type PresetSummary,
  type Richness,
} from "./engine";
import { EngineDown } from "./AutoeditPages";
import { useAutoeditText, type AutoeditText } from "./text";
import { GlyphBadges } from "./Glyphs";
import { SkeletonGrid } from "./Skeleton";
import "./autoedit.css";

type Tab = "presets" | "groups";

interface EditorState {
  id?: string;
  title: string;
  base: BaseStyle;
  groups: string[];
}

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
  if (!src) return <img src={poster} alt={label} loading="lazy" />;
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

function EffectCard({ effect, tx, onRemove }: { effect: EffectItem; tx: AutoeditText; onRemove?: () => Promise<unknown> }) {
  const [confirming, setConfirming] = useState(false);
  return (
    <figure className="autoedit-sample" onMouseLeave={() => setConfirming(false)}>
      <SampleVideo src={engineUrl(effect.video) ?? ""} poster={engineUrl(effect.image)} label={effect.name} />
      {onRemove ? (
        <button
          type="button"
          className={`autoedit-icon-btn danger autoedit-effect-remove ${confirming ? "confirming" : ""}`}
          aria-label={tx.removeEffect}
          title={tx.removeEffect}
          onClick={() => (confirming ? void onRemove() : setConfirming(true))}
        >
          <IconClose size={13} aria-hidden />
          {confirming ? <span>{tx.removeEffect}</span> : null}
        </button>
      ) : null}
      <figcaption>
        <strong>{effect.name}</strong>
        <span title={effect.desc}>{effect.desc}</span>
      </figcaption>
    </figure>
  );
}

// ---------------------------------------------------------------- richness

function RichnessMeter({ r, tx, compact }: { r: Richness; tx: AutoeditText; compact?: boolean }) {
  return (
    <div className={`autoedit-richness ${compact ? "compact" : ""}`} title={`${tx.richness} ${r.score} · ${r.level}`}>
      <span>
        {tx.richness} <strong>{r.score}</strong> · {r.level}
      </span>
      <div className="autoedit-progress">
        <div style={{ width: `${r.score}%` }} />
      </div>
    </div>
  );
}

function RichnessPanel({ r, tx, onAddGroup, onExtract }: {
  r: Richness;
  tx: AutoeditText;
  onAddGroup: (groupId: string) => void;
  onExtract: () => void;
}) {
  return (
    <section className="autoedit-richness-panel">
      <div className="autoedit-richness-head">
        <div className="autoedit-richness-score">
          <strong>{r.score}</strong>
          <span>{r.level}</span>
        </div>
        <div className="autoedit-richness-cats">
          {r.categories.map((c) => (
            <span key={c.key} className={c.count >= 2 ? "full" : c.count ? "thin" : "none"}>
              {c.label} {c.count}
            </span>
          ))}
        </div>
      </div>
      {r.suggestions.length ? (
        <ul className="autoedit-suggestions">
          {r.suggestions.map((sug) => (
            <li key={sug.key}>
              <div>
                <strong>
                  {sug.missing ? tx.suggestMissing : tx.suggestThin}「{sug.label}」
                </strong>
                <span>{sug.hint}</span>
                <em>
                  {tx.suggestFind}
                  {sug.find}
                </em>
              </div>
              <div className="autoedit-suggestion-actions">
                {sug.groups.map((g) => (
                  <Button key={g.id} size="sm" onClick={() => onAddGroup(g.id)}>
                    <IconPlus size={12} aria-hidden /> {g.title}
                  </Button>
                ))}
                <Button size="sm" onClick={onExtract}>
                  <IconSparkles size={12} aria-hidden /> {tx.extractVideo}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="dest-row-meta">{tx.richnessFull}</p>
      )}
      {r.unreachable.length ? (
        <p className="dest-row-meta">
          {tx.unreachable}
          {r.unreachable.join("、")}
        </p>
      ) : null}
      {r.unusableEffects ? (
        <p className="dest-row-meta">
          {r.unusableEffects} {tx.unusableEffects}
        </p>
      ) : null}
    </section>
  );
}

// ---------------------------------------------------------------- page

export function PresetsPage() {
  const tx = useAutoeditText();
  const [tab, setTab] = useState<Tab>("presets");
  const presets = useEngine<PresetSummary[]>("/api/presets", 6000);
  const groups = useEngine<GroupSummary[]>("/api/groups", 6000);
  const extractions = useEngine<ExtractionJob[]>("/api/extractions", 3000);
  const [openPreset, setOpenPreset] = useState<string | null>(null);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [extracting, setExtracting] = useState(false);
  const reload = () => {
    void presets.reload();
    void groups.reload();
  };

  const modals = (
    <>
      {editor ? (
        <PresetEditor
          initial={editor}
          groups={groups.data ?? []}
          tx={tx}
          onClose={() => setEditor(null)}
          onSaved={(id) => {
            setEditor(null);
            reload();
            setOpenGroup(null);
            setTab("presets");
            setOpenPreset(id);
          }}
        />
      ) : null}
      {extracting ? (
        <ExtractModal
          tx={tx}
          onClose={() => setExtracting(false)}
          onSubmitted={() => {
            setExtracting(false);
            setTab("groups");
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
          onEdit={(p) => setEditor({ id: p.id, title: p.title, base: p.base, groups: p.groups.map((g) => g.id) })}
          onExtend={(p, gid) =>
            setEditor({ title: `${p.title} · ${tx.extended}`, base: p.base, groups: [...p.groups.map((g) => g.id), gid] })
          }
          onExtract={() => setExtracting(true)}
          onDeleted={() => {
            setOpenPreset(null);
            reload();
          }}
        />
        {modals}
      </>
    );
  }
  if (openGroup) {
    return (
      <>
        <GroupDetailView
          id={openGroup}
          tx={tx}
          onBack={() => setOpenGroup(null)}
          onNewPreset={(g) => setEditor({ title: g.title, base: g.base, groups: [g.id] })}
          onChanged={reload}
          onDeleted={() => {
            setOpenGroup(null);
            reload();
          }}
        />
        {modals}
      </>
    );
  }

  const unfinished = (extractions.data ?? []).filter((j) => j.status !== "done");
  const engineError = presets.error ?? groups.error;
  return (
    <div className="route-scroll">
      <div className="page-frame autoedit-frame-wide">
        <div className="page-header autoedit-page-head">
          <h1 className="page-title">{tx.presetsTitle}</h1>
          {tab === "presets" ? (
            <Button variant="primary" onClick={() => setEditor({ title: "", base: "serif", groups: [] })}>
              <IconPlus size={14} aria-hidden /> {tx.addPreset}
            </Button>
          ) : (
            <Button variant="primary" onClick={() => setExtracting(true)}>
              <IconSparkles size={14} aria-hidden /> {tx.extractVideo}
            </Button>
          )}
        </div>
        <SegmentedControl<Tab>
          value={tab}
          onChange={setTab}
          role="tablist"
          label={tx.presetsTitle}
          className="autoedit-tabs"
          options={[
            { value: "presets", label: `${tx.tabPresets} ${presets.data?.length ?? ""}` },
            { value: "groups", label: `${tx.tabGroups} ${groups.data?.length ?? ""}` },
          ]}
        />
        {engineError ? <EngineDown tx={tx} onRetry={reload} /> : null}
        {!engineError && !(tab === "presets" ? presets.data : groups.data) ? (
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
                  {p.richness ? <RichnessMeter r={p.richness} tx={tx} compact /> : null}
                  <div className="autoedit-tags">
                    <span>{p.base === "serif" ? tx.baseSerif : tx.baseDefault}</span>
                    {p.groups.map((g) => (
                      <span key={g.id}>{g.title}</span>
                    ))}
                    <span>
                      {p.sampleCount} {tx.effects}
                    </span>
                  </div>
                </div>
                {!p.official ? (
                  <TileActions
                    tx={tx}
                    onEdit={() => setEditor({ id: p.id, title: p.title, base: p.base, groups: p.groups.map((g) => g.id) })}
                    onDelete={() => deletePreset(p.id).then(reload)}
                  />
                ) : null}
              </Tile>
            ))}
          </div>
        ) : (
          <div className="autoedit-preset-grid">
            {unfinished.map((j) => (
              <ExtractionTile key={j.id} job={j} tx={tx} onChanged={() => void extractions.reload()} />
            ))}
            {(groups.data ?? []).map((g) => (
              <Tile key={g.id} onOpen={() => setOpenGroup(g.id)}>
                {g.cover ? <img src={engineUrl(g.cover)} alt="" /> : <div className="autoedit-pick-ph" />}
                <div className="autoedit-preset-tile-body">
                  <div className="autoedit-preset-head">
                    <IconSparkles size={15} aria-hidden />
                    <strong>{g.title}</strong>
                    <span className={`autoedit-badge ${g.official ? "" : "muted"}`}>{g.official ? tx.official : tx.extracted}</span>
                  </div>
                  {g.desc ? <p className="dest-row-meta">{g.desc}</p> : null}
                  <div className="autoedit-tags">
                    <span>
                      {g.effectCount} {tx.effects}
                    </span>
                    {g.tags.slice(0, 4).map((tag) => (
                      <span key={tag}>{tag}</span>
                    ))}
                  </div>
                  <p className="dest-row-meta">{g.usedBy.length ? `${tx.usedBy}：${g.usedBy.join("、")}` : tx.unused}</p>
                </div>
                {!g.official ? <TileActions tx={tx} onDelete={() => deleteGroup(g.id).then(reload)} /> : null}
              </Tile>
            ))}
            {groups.data && !groups.data.some((g) => !g.official) && !unfinished.length ? (
              <p className="dest-row-meta">{tx.groupsEmpty}</p>
            ) : null}
          </div>
        )}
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
            const res = await fetch(engineUrl(`/api/extractions/${encodeURIComponent(job.id)}`) ?? "", { method: "DELETE" });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            onChanged();
          }}
        />
      ) : null}
    </div>
  );
}

function Modal({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer: ReactNode }) {
  useEscape(onClose);
  return (
    <div className="autoedit-modal-backdrop" onClick={onClose} role="presentation">
      <div className="autoedit-dialog" onClick={(event) => event.stopPropagation()} role="dialog" aria-label={title}>
        <div className="autoedit-dialog-head">
          <strong>{title}</strong>
          <button type="button" className="autoedit-icon-btn" onClick={onClose} aria-label="close">
            <IconClose size={14} aria-hidden />
          </button>
        </div>
        <div className="autoedit-dialog-body">{children}</div>
        <div className="autoedit-dialog-foot">{footer}</div>
      </div>
    </div>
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

// ---------------------------------------------------------------- preset editor

function PresetEditor({ initial, groups, tx, onClose, onSaved }: {
  initial: EditorState;
  groups: GroupSummary[];
  tx: AutoeditText;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const [title, setTitle] = useState(initial.title);
  const [base, setBase] = useState<BaseStyle>(initial.base);
  const [picked, setPicked] = useState<string[]>(initial.groups);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = Boolean(title.trim() && picked.length && !busy);
  const toggle = (id: string) => setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const body = { title: title.trim(), base, groups: picked };
      const saved = initial.id ? await updatePreset(initial.id, body) : await createPreset(body);
      onSaved(String(saved.id));
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };
  const effects = groups.filter((g) => picked.includes(g.id)).reduce((n, g) => n + g.effectCount, 0);
  const live = useEngine<Richness>(picked.length ? `/api/richness?base=${base}&groups=${picked.map(encodeURIComponent).join(",")}` : null);
  return (
    <Modal
      title={initial.id ? tx.editPreset : tx.newPreset}
      onClose={onClose}
      footer={
        <>
          <span className="dest-row-meta autoedit-dialog-note">
            {picked.length ? `${picked.length} ${tx.groupsPicked} · ${effects} ${tx.effects}` : tx.pickGroupsHint}
          </span>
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
          {(["serif", "default"] as const).map((b) => (
            <button key={b} type="button" className={base === b ? "selected" : ""} onClick={() => setBase(b)}>
              <strong>{b === "serif" ? tx.baseSerif : tx.baseDefault}</strong>
              <span>{b === "serif" ? tx.baseSerifHint : tx.baseDefaultHint}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="autoedit-field">
        <span>{tx.tabGroups}</span>
        <div className="autoedit-group-pick">
          {groups.map((g) => {
            const on = picked.includes(g.id);
            return (
              <button key={g.id} type="button" className={on ? "selected" : ""} onClick={() => toggle(g.id)} aria-pressed={on}>
                {g.cover ? <img src={engineUrl(g.cover)} alt="" /> : <div className="autoedit-pick-ph" />}
                <span className="autoedit-group-pick-text">
                  <strong>{g.title}</strong>
                  <span>
                    {g.official ? `${tx.official} · ` : `${tx.extracted} · `}
                    {g.effectCount} {tx.effects}
                  </span>
                </span>
                <span className="autoedit-check">{on ? <IconCheck size={13} aria-hidden /> : null}</span>
              </button>
            );
          })}
        </div>
      </div>
      {live.data && picked.length ? (
        <div className="autoedit-field">
          <RichnessMeter r={live.data} tx={tx} />
          {live.data.suggestions.length ? (
            <span className="dest-row-meta">
              {tx.suggestShort}
              {live.data.suggestions.map((sg) => sg.label).join("、")}
            </span>
          ) : null}
        </div>
      ) : null}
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

function PresetDetailView({ id, tx, onBack, onEdit, onExtend, onExtract, onDeleted }: {
  id: string;
  tx: AutoeditText;
  onBack: () => void;
  onEdit: (p: PresetDetail) => void;
  onExtend: (p: PresetDetail, groupId: string) => void;
  onExtract: () => void;
  onDeleted: () => void;
}) {
  const preset = useEngine<PresetDetail>(`/api/presets/${encodeURIComponent(id)}`, 6000);
  const p = preset.data;
  const [error, setError] = useState<string | null>(null);
  const addGroup = (gid: string) => {
    if (!p) return;
    if (p.official) return onExtend(p, gid);     // 官方预设不能改：带上建议的动效组新建一个
    updatePreset(p.id, { groups: [...p.groups.map((g) => g.id), gid] })
      .then(() => preset.reload())
      .catch((err: unknown) => setError(errorText(err)));
  };
  return (
    <div className="route-scroll">
      <div className="page-frame autoedit-frame-wide">
        <DetailHead
          tx={tx}
          onBack={onBack}
          title={p?.title ?? id}
          meta={p ? `${p.base === "serif" ? tx.baseSerif : tx.baseDefault} · ${p.sampleCount} ${tx.effects}` : null}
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
        {p?.richness ? <RichnessPanel r={p.richness} tx={tx} onAddGroup={addGroup} onExtract={onExtract} /> : null}
        {error ? <p className="autoedit-error">{error}</p> : null}
        {p?.groupDetails.map((g) => (
          <section key={g.id} className="autoedit-group-section">
            <h2 className="autoedit-step">
              {g.title} · {g.effects.length}
            </h2>
            <div className="autoedit-sample-grid">
              {g.effects.map((e) => (
                <EffectCard key={e.id} effect={e} tx={tx} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function GroupDetailView({ id, tx, onBack, onNewPreset, onChanged, onDeleted }: {
  id: string;
  tx: AutoeditText;
  onBack: () => void;
  onNewPreset: (g: GroupDetail) => void;
  onChanged: () => void;
  onDeleted: () => void;
}) {
  const group = useEngine<GroupDetail>(`/api/groups/${encodeURIComponent(id)}`);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const g = group.data;
  const change = async (body: { title?: string; removeEffects?: string[] }) => {
    try {
      await updateGroup(id, body);
      setError(null);
      await group.reload();
      onChanged();
    } catch (err) {
      setError(errorText(err));
    }
  };
  const title =
    renaming !== null ? (
      <span className="autoedit-rename">
        <input
          className="autoedit-input"
          value={renaming}
          maxLength={40}
          autoFocus
          onChange={(event) => setRenaming(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && renaming.trim()) void change({ title: renaming.trim() }).then(() => setRenaming(null));
            if (event.key === "Escape") setRenaming(null);
          }}
        />
        <button
          type="button"
          className="autoedit-icon-btn"
          aria-label={tx.save}
          disabled={!renaming.trim()}
          onClick={() => void change({ title: renaming.trim() }).then(() => setRenaming(null))}
        >
          <IconCheck size={14} aria-hidden />
        </button>
      </span>
    ) : (
      <span className="autoedit-rename">
        {g?.title ?? id}
        {g && !g.official ? (
          <button type="button" className="autoedit-icon-btn" aria-label={tx.rename} title={tx.rename} onClick={() => setRenaming(g.title)}>
            <IconPencil size={14} aria-hidden />
          </button>
        ) : null}
      </span>
    );
  return (
    <div className="route-scroll">
      <div className="page-frame autoedit-frame-wide">
        <DetailHead
          tx={tx}
          onBack={onBack}
          title={title}
          meta={g ? `${g.effectCount} ${tx.effects} · ${g.usedBy.length ? `${tx.usedBy}：${g.usedBy.join("、")}` : tx.unused}` : null}
          actions={
            g ? (
              <>
                <Button variant="primary" onClick={() => onNewPreset(g)}>
                  <IconPlus size={14} aria-hidden /> {tx.groupNewPreset}
                </Button>
                {!g.official ? (
                  <ConfirmButton label={tx.deleteGroup} confirm={tx.confirmDelete} onConfirm={() => deleteGroup(g.id).then(onDeleted)} />
                ) : null}
              </>
            ) : null
          }
        />
        {group.error ? <EngineDown tx={tx} onRetry={() => void group.reload()} /> : null}
        {error ? <p className="autoedit-error">{error}</p> : null}
        {!g && !group.error ? <SkeletonGrid count={6} gridClass="autoedit-sample-grid" cardClass="autoedit-skel-sample" /> : null}
        {g ? (
          <div className="autoedit-sample-grid">
            {g.effects.map((e) => (
              <EffectCard
                key={e.id}
                effect={e}
                tx={tx}
                onRemove={g.official || g.effects.length < 2 ? undefined : () => change({ removeEffects: [e.id] })}
              />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
