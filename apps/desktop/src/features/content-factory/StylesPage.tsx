// 写作风格: local Writing DNA styles under ~/Documents/NexCut/写作风格. Importing samples and
// distilling run as agent tasks (bundled writing-dna skills); a distilled profile can be synced
// to the account so cloud script generation can use it.
import { useState } from "react";
import type { NexcutLocalStyle } from "@pi-desktop/shared";
import { Button } from "../../components/ui";
import { IconCloudDown, IconEye, IconFolderOpen, IconPencil, IconPlus, IconSparkles } from "../../components/icons";
import { api } from "../../lib/api";
import { SkeletonGrid } from "../autoedit/Skeleton";
import { cloud } from "./cloud";
import { parseLinks, styleDistillPrompt } from "./contentModel";
import { ErrorNote, Modal, PageHead, errorText } from "./FactoryParts";
import { startProjectWithStyle } from "./flows";
import { startAgentTask, usePolled } from "./shared";
import { StyleDetail } from "./StyleDetail";
import { useFactoryText, type FactoryText } from "./text";

/** Main rejects shorter pasted samples (nexcut-local addLocalStyleText). */
const MIN_SAMPLE_CHARS = 80;

/** Push a distilled local profile to the account: update the same-named cloud style, or create it. */
export async function syncStyleToCloud(name: string): Promise<void> {
  const local = await api.readNexcutStyle(name);
  const existing = (await cloud.listStyles()).find((item) => item.name === name);
  if (existing) await cloud.updateStyleProfile(existing.id, local.profile, local.summary);
  else await cloud.createStyle(name, local.profile, local.summary);
}

/** 同步到小程序 with its progress and outcome line, shared by a card and the detail view. */
function useStyleSync(name: string, tx: FactoryText) {
  const [syncing, setSyncing] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const sync = async () => {
    setSyncing(true);
    setNote(null);
    try {
      await syncStyleToCloud(name);
      setNote(tx.synced);
    } catch (error) {
      setNote(errorText(error, tx));
    } finally {
      setSyncing(false);
    }
  };
  return { syncing, note, sync };
}

export function StylesPage() {
  const tx = useFactoryText();
  const styles = usePolled(() => api.listNexcutStyles());
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [actionError, setActionError] = useState<unknown>(null);
  const reveal = (name?: string) => {
    setActionError(null);
    api.revealNexcutStyles(name).catch(setActionError);
  };
  const list = styles.data ?? [];
  const opened = open ? list.find((style) => style.name === open) : undefined;
  if (opened) {
    return (
      <div className="route-scroll">
        <div className="page-frame autoedit-frame-wide">
          <PageHead title={tx.stylesTitle} />
          <OpenedStyle key={opened.name} style={opened} tx={tx} onBack={() => setOpen(null)} onReveal={() => reveal(opened.name)} />
        </div>
      </div>
    );
  }
  return (
    <div className="route-scroll">
      <div className="page-frame autoedit-frame-wide">
        <PageHead title={tx.stylesTitle}>
          <button type="button" className="autoedit-icon-btn cf-head-icon" aria-label={tx.openStylesFolder} title={tx.openStylesFolder} onClick={() => reveal()}>
            <IconFolderOpen size={15} aria-hidden />
          </button>
          <Button variant="primary" onClick={() => setCreating(true)}>
            <IconPlus size={14} aria-hidden /> {tx.newStyle}
          </Button>
        </PageHead>
        <ErrorNote error={styles.error ?? actionError} tx={tx} />
        {styles.loading ? <SkeletonGrid count={6} gridClass="cf-grid" cardClass="cf-skel-card" /> : null}
        {styles.data && list.length === 0 ? <p className="dest-row-meta cf-empty">{tx.stylesEmpty}</p> : null}
        <div className="cf-grid">
          {list.map((style) => (
            <StyleCard key={style.name} style={style} tx={tx} onOpen={() => setOpen(style.name)} onReveal={() => reveal(style.name)} />
          ))}
        </div>
      </div>
      {creating ? (
        <NewStyleModal
          tx={tx}
          onClose={() => setCreating(false)}
          onDone={() => {
            setCreating(false);
            void styles.reload();
          }}
        />
      ) : null}
    </div>
  );
}

function OpenedStyle({ style, tx, onBack, onReveal }: { style: NexcutLocalStyle; tx: FactoryText; onBack: () => void; onReveal: () => void }) {
  const { syncing, note, sync } = useStyleSync(style.name, tx);
  return (
    <StyleDetail
      style={style}
      tx={tx}
      syncing={syncing}
      note={note}
      onBack={onBack}
      onUse={() => void startProjectWithStyle(style.name)}
      onSync={() => void sync()}
      onDistill={() => void startAgentTask(styleDistillPrompt({ name: style.name, again: style.distilled }))}
      onReveal={onReveal}
    />
  );
}

function StyleCard({ style, tx, onOpen, onReveal }: { style: NexcutLocalStyle; tx: FactoryText; onOpen: () => void; onReveal: () => void }) {
  const { syncing, note, sync } = useStyleSync(style.name, tx);
  return (
    <article className="cf-card cf-style" tabIndex={-1}>
      <div className="cf-card-body">
        {style.builtin ? null : (
          <div className="cf-card-tags">
            <span className={`autoedit-chip ${style.distilled ? "done" : ""}`}>{style.distilled ? tx.distilled : tx.pending}</span>
            <span className="cf-meta">{tx.samples(style.sampleCount)}</span>
          </div>
        )}
        <strong className="cf-card-title">{style.name}</strong>
        {style.summary ? <p className="cf-snippet">{style.summary}</p> : null}
        {style.builtin ? <span className="cf-meta cf-builtin-mark" data-builtin-style>{tx.builtinStyle}</span> : null}
        {note ? <p className="cf-note" role="status">{note}</p> : null}
      </div>
      {/* Clicking the card outside its buttons opens the style. */}
      <div className="cf-card-actions" onClick={(event) => { if (event.target === event.currentTarget) onOpen(); }}>
        <button type="button" className="autoedit-act primary" data-action="view-style" onClick={onOpen}>
          <IconEye size={14} aria-hidden /> {tx.viewStyle}
        </button>
        {/* A built-in style has no samples of its own to distill from. */}
        {style.builtin ? null : (
          <button
            type="button"
            className="autoedit-act"
            onClick={() => void startAgentTask(styleDistillPrompt({ name: style.name, again: style.distilled }))}
          >
            <IconSparkles size={14} aria-hidden /> {style.distilled ? tx.redistill : tx.distill}
          </button>
        )}
        <button type="button" className="autoedit-act" onClick={() => void startProjectWithStyle(style.name)}>
          <IconPencil size={14} aria-hidden /> {tx.useStyle}
        </button>
        <button type="button" className="autoedit-act" disabled={!style.distilled || syncing} title={tx.syncCloudHint} onClick={() => void sync()}>
          <IconCloudDown size={14} aria-hidden /> {syncing ? tx.syncing : tx.syncCloud}
        </button>
        {style.builtin ? null : (
          <button type="button" className="autoedit-act" onClick={onReveal}>
            <IconFolderOpen size={14} aria-hidden /> {tx.openFolder}
          </button>
        )}
      </div>
    </article>
  );
}

function NewStyleModal({ tx, onClose, onDone }: { tx: FactoryText; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState("");
  const [links, setLinks] = useState("");
  const [text, setText] = useState("");
  const [created, setCreated] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const trimmed = name.trim();
  // The folder is created once per name; opening the samples folder before submitting needs it too.
  const ensureCreated = async (): Promise<string> => {
    if (created === trimmed) return trimmed;
    const folder = await api.createNexcutStyle(trimmed);
    setCreated(trimmed);
    return folder;
  };
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try { await fn(); } catch (err) { setError(err); } finally { setBusy(false); }
  };
  const openSamples = () => run(async () => {
    await ensureCreated();
    await api.revealNexcutStyles(trimmed);
  });
  const pasted = text.trim();
  const tooShort = pasted.length > 0 && [...pasted].length < MIN_SAMPLE_CHARS;
  const submit = () => run(async () => {
    await ensureCreated();
    if (pasted) await api.addNexcutStyleText(trimmed, pasted.split(/\r?\n/)[0].slice(0, 30) || tx.pastedTitle, pasted);
    onDone();
    await startAgentTask(styleDistillPrompt({ name: trimmed, links: parseLinks(links), pastedText: Boolean(pasted) }));
  });
  return (
    <Modal
      title={tx.newStyle}
      tx={tx}
      onClose={onClose}
      footer={
        <>
          <Button disabled={!trimmed || busy} onClick={() => void openSamples()}>
            <IconFolderOpen size={14} aria-hidden /> {tx.openSamples}
          </Button>
          <span className="autoedit-dialog-note" />
          <Button onClick={onClose}>{tx.cancel}</Button>
          <Button variant="primary" disabled={!trimmed || busy || tooShort} onClick={() => void submit()}>
            {tx.styleCreate}
          </Button>
        </>
      }
    >
      <label className="autoedit-field">
        <span>{tx.styleName}</span>
        <input className="autoedit-input" autoFocus placeholder={tx.styleNamePh} value={name} onChange={(event) => setName(event.currentTarget.value)} />
      </label>
      <label className="autoedit-field">
        <span>{tx.styleLinks}</span>
        <textarea className="autoedit-input cf-textarea" rows={3} value={links} onChange={(event) => setLinks(event.currentTarget.value)} />
      </label>
      <label className="autoedit-field">
        <span>{tx.styleText}</span>
        <textarea className="autoedit-input cf-textarea" rows={6} value={text} onChange={(event) => setText(event.currentTarget.value)} />
      </label>
      <ErrorNote error={tooShort ? tx.styleTextTooShort : error} tx={tx} />
    </Modal>
  );
}
