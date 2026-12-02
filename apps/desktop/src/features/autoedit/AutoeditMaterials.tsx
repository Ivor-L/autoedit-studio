// 我的素材: folders of the user's own images and videos. Uploads are tagged by the vision model in the engine;
// smart edit jobs with material source "mine" search these tags. Videos preview on hover.
import { useRef, useState, type DragEvent, type KeyboardEvent } from "react";
import { Button, Select } from "../../components/ui";
import {
  IconCheck,
  IconClose,
  IconFolder,
  IconFolderOpen,
  IconPencil,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconTrash,
  IconVideo,
} from "../../components/icons";
import {
  createFolder,
  deleteFolder,
  deleteMaterial,
  engineUrl,
  renameFolder,
  retagMaterial,
  updateMaterial,
  uploadMaterial,
  useEngine,
  useEscape,
  type MaterialFolder,
  type MaterialItem,
} from "./engine";
import { EngineDown } from "./AutoeditPages";
import { useAutoeditText, type AutoeditText } from "./text";
import { useHubTabs } from "./hubs";
import { GlyphBadges } from "./Glyphs";
import { SkeletonBlock, SkeletonGrid } from "./Skeleton";
import "./autoedit.css";

const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));
const ACCEPT = "image/*,video/*";
const accepted = (f: File) => f.type.startsWith("image/") || f.type.startsWith("video/") || /\.(heic|mov|mkv)$/i.test(f.name);

export function MaterialsPage() {
  const tx = useAutoeditText();
  const hubTabs = useHubTabs();
  const [folder, setFolder] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const folders = useEngine<MaterialFolder[]>("/api/materials/folders", 5000);
  const params = new URLSearchParams();
  if (folder) params.set("folder", folder);
  if (query.trim()) params.set("q", query.trim());
  const items = useEngine<MaterialItem[]>(`/api/materials?${params.toString()}`, 3000);
  const [open, setOpen] = useState<MaterialItem | null>(null);
  const [upload, setUpload] = useState<{ done: number; total: number; ratio: number; error?: string } | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const reload = () => {
    void folders.reload();
    void items.reload();
  };

  const send = async (files: File[]) => {
    const list = files.filter(accepted);
    if (!list.length) return;
    let failed: string | undefined;
    for (let i = 0; i < list.length; i += 1) {
      setUpload({ done: i, total: list.length, ratio: 0 });
      try {
        await uploadMaterial(list[i], folder, (ratio) => setUpload({ done: i, total: list.length, ratio }));
      } catch (err) {
        failed = `${list[i].name}：${errorText(err)}`;
      }
      reload();
    }
    setUpload(failed ? { done: list.length, total: list.length, ratio: 1, error: failed } : null);
  };
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    void send(Array.from(event.dataTransfer.files ?? []));
  };

  const current = folders.data?.find((f) => f.id === folder);
  const list = items.data ?? [];
  return (
    <div className="route-scroll">
      <div className="page-frame autoedit-frame-wide">
        <div className={`page-header autoedit-page-head ${hubTabs ? "in-hub" : ""}`}>
          {hubTabs ?? <h1 className="page-title">{tx.materialsTitle}</h1>}
          <div className="autoedit-head-actions">
            <label className="autoedit-search">
              <IconSearch size={14} aria-hidden />
              <input placeholder={tx.searchPh} value={query} onChange={(event) => setQuery(event.currentTarget.value)} />
              {query ? (
                <button type="button" onClick={() => setQuery("")} aria-label="clear">
                  <IconClose size={12} aria-hidden />
                </button>
              ) : null}
            </label>
            <Button variant="primary" disabled={Boolean(upload && !upload.error)} onClick={() => fileInput.current?.click()}>
              <IconPlus size={14} aria-hidden /> {tx.upload}
            </Button>
            <input
              ref={fileInput}
              type="file"
              accept={ACCEPT}
              multiple
              hidden
              onChange={(event) => {
                void send(Array.from(event.currentTarget.files ?? []));
                event.currentTarget.value = "";
              }}
            />
          </div>
        </div>
        {folders.error ? <EngineDown tx={tx} onRetry={reload} /> : null}
        <div className="autoedit-materials">
          <FolderList tx={tx} folders={folders.data ?? []} loading={!folders.data && !folders.error} active={folder} onPick={setFolder} onChanged={reload} />
          <section
            className={`autoedit-material-area ${dragging ? "dragging" : ""}`}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={(event) => {
              if (event.currentTarget === event.target) setDragging(false);
            }}
            onDrop={onDrop}
          >
            <div className="autoedit-material-bar">
              <strong>{current?.name ?? tx.allMaterials}</strong>
              <span className="dest-row-meta">{list.length}</span>
              {upload ? (
                <span className={`autoedit-upload-note ${upload.error ? "error" : ""}`}>
                  {upload.error ??
                    `${tx.uploadingN} ${upload.done + 1}/${upload.total} · ${Math.round(upload.ratio * 100)}%`}
                  {upload.error ? (
                    <button type="button" onClick={() => setUpload(null)} aria-label="close">
                      <IconClose size={12} aria-hidden />
                    </button>
                  ) : null}
                </span>
              ) : null}
            </div>
            {!items.data && !items.error ? (
              <SkeletonGrid count={10} gridClass="autoedit-material-grid" cardClass="autoedit-skel-material" />
            ) : list.length ? (
              <div className="autoedit-material-grid">
                {list.map((item) => (
                  <MaterialCard key={item.id} item={item} tx={tx} onOpen={() => setOpen(item)} onChanged={reload} />
                ))}
              </div>
            ) : (
              <button type="button" className="autoedit-drop autoedit-material-empty" onClick={() => fileInput.current?.click()}>
                <GlyphBadges names={["image", "video", "folder"]} />
                <strong>{query ? tx.materialsEmpty : tx.uploadTitle}</strong>
                <span>{tx.uploadHint}</span>
              </button>
            )}
          </section>
        </div>
      </div>
      {open ? (
        <MaterialModal
          item={list.find((i) => i.id === open.id) ?? open}
          folders={folders.data ?? []}
          tx={tx}
          onClose={() => setOpen(null)}
          onChanged={reload}
        />
      ) : null}
    </div>
  );
}

function FolderList({ tx, folders, loading, active, onPick, onChanged }: {
  tx: AutoeditText;
  folders: MaterialFolder[];
  loading: boolean;
  active: string | null;
  onPick: (id: string | null) => void;
  onChanged: () => void;
}) {
  const [naming, setNaming] = useState<{ id?: string; name: string } | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    if (!naming?.name.trim()) return setNaming(null);
    try {
      const saved = naming.id ? await renameFolder(naming.id, naming.name.trim()) : await createFolder(naming.name.trim());
      setNaming(null);
      setError(null);
      onChanged();
      if (!naming.id) onPick(String(saved.id));
    } catch (err) {
      setError(errorText(err));
    }
  };
  const onKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") void save();
    if (event.key === "Escape") setNaming(null);
  };
  const nameInput = (
    <span className="autoedit-folder-edit">
      <input
        className="autoedit-input"
        autoFocus
        maxLength={30}
        placeholder={tx.folderNamePh}
        value={naming?.name ?? ""}
        onChange={(event) => {
          const name = event.currentTarget.value;
          setNaming((n) => (n ? { ...n, name } : n));
        }}
        onKeyDown={onKey}
      />
      <button type="button" className="autoedit-icon-btn" onClick={() => void save()} aria-label={tx.save}>
        <IconCheck size={13} aria-hidden />
      </button>
    </span>
  );
  return (
    <aside className="autoedit-folders">
      <button type="button" className={`autoedit-folder ${active === null ? "active" : ""}`} onClick={() => onPick(null)}>
        <IconFolderOpen size={15} aria-hidden />
        <span>{tx.allMaterials}</span>
      </button>
      {loading ? [0, 1, 2].map((i) => <SkeletonBlock key={i} className="autoedit-skel-folder" />) : null}
      {folders.map((f) =>
        naming?.id === f.id ? (
          <div key={f.id} className="autoedit-folder">
            {nameInput}
          </div>
        ) : (
          <div
            key={f.id}
            className={`autoedit-folder ${active === f.id ? "active" : ""}`}
            role="button"
            tabIndex={0}
            onClick={() => onPick(f.id)}
            onKeyDown={(event) => {
              if (event.key === "Enter") onPick(f.id);
            }}
            onMouseLeave={() => setConfirm(null)}
          >
            <IconFolder size={15} aria-hidden />
            <span>{f.name}</span>
            <em>{f.count}</em>
            <span className="autoedit-folder-actions" onClick={(event) => event.stopPropagation()} role="presentation">
              <button type="button" aria-label={tx.rename} title={tx.rename} onClick={() => setNaming({ id: f.id, name: f.name })}>
                <IconPencil size={12} aria-hidden />
              </button>
              <button
                type="button"
                className={confirm === f.id ? "confirming" : ""}
                aria-label={tx.delete}
                title={confirm === f.id ? tx.confirmDelete : tx.delete}
                onClick={() => {
                  if (confirm !== f.id) return setConfirm(f.id);
                  void deleteFolder(f.id)
                    .then(() => {
                      if (active === f.id) onPick(null);
                      onChanged();
                    })
                    .catch((err: unknown) => setError(errorText(err)));
                }}
              >
                <IconTrash size={12} aria-hidden />
                {confirm === f.id ? <span>{tx.confirmDelete}</span> : null}
              </button>
            </span>
          </div>
        ),
      )}
      {naming && !naming.id ? (
        <div className="autoedit-folder">{nameInput}</div>
      ) : (
        <button type="button" className="autoedit-folder autoedit-folder-new" onClick={() => setNaming({ name: "" })}>
          <IconPlus size={14} aria-hidden />
          <span>{tx.newFolder}</span>
        </button>
      )}
      {error ? <p className="autoedit-error">{error}</p> : null}
    </aside>
  );
}

function MaterialCard({ item, tx, onOpen, onChanged }: { item: MaterialItem; tx: AutoeditText; onOpen: () => void; onChanged: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [confirming, setConfirming] = useState(false);
  const enter = () => void video.current?.play().catch(() => undefined);
  const leave = () => {
    setConfirming(false);
    if (video.current) {
      video.current.pause();
      video.current.currentTime = 0;
    }
  };
  return (
    <div
      className="autoedit-material"
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === "Enter") onOpen();
      }}
      onMouseEnter={enter}
      onMouseLeave={leave}
    >
      <div className="autoedit-material-thumb">
        {item.kind === "video" && item.file ? (
          <video ref={video} src={engineUrl(item.file)} poster={engineUrl(item.thumb)} muted loop playsInline preload="none" />
        ) : item.thumb ? (
          <img src={engineUrl(item.thumb)} alt="" loading="lazy" />
        ) : null}
        {item.kind === "video" ? (
          <span className="autoedit-material-dur">
            <IconVideo size={11} aria-hidden /> {item.duration.toFixed(1)}s
          </span>
        ) : null}
        {item.status === "tagging" ? <span className="autoedit-material-status">{tx.tagging}…</span> : null}
        {item.status === "failed" ? <span className="autoedit-material-status failed">{tx.tagFailed}</span> : null}
        <button
          type="button"
          className={`autoedit-icon-btn danger autoedit-material-del ${confirming ? "confirming" : ""}`}
          aria-label={tx.delete}
          title={tx.delete}
          onClick={(event) => {
            event.stopPropagation();
            if (!confirming) return setConfirming(true);
            void deleteMaterial(item.id).then(onChanged);
          }}
        >
          <IconTrash size={13} aria-hidden />
          {confirming ? <span>{tx.confirmDelete}</span> : null}
        </button>
      </div>
      <div className="autoedit-material-body">
        <strong title={item.desc || item.name}>{item.desc || item.name}</strong>
        <div className="autoedit-tags">
          {item.tags.slice(0, 2).map((tag) => (
            <span key={tag}>{tag}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

function MaterialModal({ item, folders, tx, onClose, onChanged }: {
  item: MaterialItem;
  folders: MaterialFolder[];
  tx: AutoeditText;
  onClose: () => void;
  onChanged: () => void;
}) {
  useEscape(onClose);
  const [tag, setTag] = useState("");
  const [error, setError] = useState<string | null>(null);
  const change = async (body: { name?: string; tags?: string[]; folder?: string }) => {
    try {
      await updateMaterial(item.id, body);
      setError(null);
      onChanged();
    } catch (err) {
      setError(errorText(err));
    }
  };
  const addTag = () => {
    const value = tag.trim();
    if (!value || item.tags.includes(value)) return setTag("");
    void change({ tags: [...item.tags, value] });
    setTag("");
  };
  return (
    <div className="autoedit-modal-backdrop" onClick={onClose} role="presentation">
      <div className="autoedit-dialog autoedit-material-dialog" onClick={(event) => event.stopPropagation()} role="dialog" aria-label={item.name}>
        <div className="autoedit-dialog-head">
          <strong>{item.name}</strong>
          <button type="button" className="autoedit-icon-btn" onClick={onClose} aria-label="close">
            <IconClose size={14} aria-hidden />
          </button>
        </div>
        <div className="autoedit-material-detail">
          <div className="autoedit-material-preview">
            {item.kind === "video" && item.file ? (
              <video src={engineUrl(item.file)} poster={engineUrl(item.thumb)} controls autoPlay muted loop playsInline />
            ) : (
              <img src={engineUrl(item.file) ?? engineUrl(item.thumb)} alt={item.name} />
            )}
          </div>
          <div className="autoedit-dialog-body">
            {item.desc ? <p>{item.desc}</p> : null}
            <p className="dest-row-meta">
              {item.width}×{item.height} · {item.orientation}
              {item.kind === "video" ? ` · ${item.duration.toFixed(1)}s` : ""}
            </p>
            <div className="autoedit-field">
              <span>{tx.tagsLabel}</span>
              <div className="autoedit-tags autoedit-tags-edit">
                {item.tags.map((t) => (
                  <span key={t}>
                    {t}
                    <button type="button" aria-label={`${tx.delete} ${t}`} onClick={() => void change({ tags: item.tags.filter((x) => x !== t) })}>
                      <IconClose size={10} aria-hidden />
                    </button>
                  </span>
                ))}
                <input
                  className="autoedit-tag-input"
                  placeholder={tx.addTag}
                  value={tag}
                  maxLength={16}
                  onChange={(event) => setTag(event.currentTarget.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") addTag();
                  }}
                  onBlur={addTag}
                />
              </div>
            </div>
            {item.status === "tagging" ? <p className="dest-row-meta">{tx.tagging}…</p> : null}
            {item.status === "failed" ? <p className="autoedit-error">{item.error ?? tx.tagFailed}</p> : null}
            <label className="autoedit-field">
              <span>{tx.moveTo}</span>
              <Select aria-label={tx.moveTo}
                className="autoedit-input"
                value={item.folder ?? ""}
                onChange={(event) => void change({ folder: event.currentTarget.value })}
              >
                <option value="">{tx.noFolder}</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </Select>
            </label>
            {error ? <p className="autoedit-error">{error}</p> : null}
          </div>
        </div>
        <div className="autoedit-dialog-foot">
          <Button disabled={item.status === "tagging"} onClick={() => void retagMaterial(item.id).then(onChanged)}>
            <IconRefresh size={14} aria-hidden /> {tx.retag}
          </Button>
          <Button
            onClick={() => {
              void deleteMaterial(item.id).then(() => {
                onChanged();
                onClose();
              });
            }}
          >
            <IconTrash size={14} aria-hidden /> {tx.delete}
          </Button>
        </div>
      </div>
    </div>
  );
}
