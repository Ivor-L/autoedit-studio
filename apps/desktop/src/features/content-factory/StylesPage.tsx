// Local writing styles: cards open details; use/distill/folder actions live in the detail header.
import { useState } from "react";
import type { NexcutLocalStyle } from "@pi-desktop/shared";
import { Button } from "../../components/ui";
import { IconFolderOpen, IconPlus } from "../../components/icons";
import { api } from "../../lib/api";
import { FactorySkeleton, showInitialSkeleton } from "./FactorySkeleton";
import { parseLinks, styleDistillPrompt } from "./contentModel";
import { ErrorNote, Modal, PageHead } from "./FactoryParts";
import { startProjectWithStyle } from "./flows";
import { startAgentTask, usePolled } from "./shared";
import { StyleDetail } from "./StyleDetail";
import { useFactoryText, type FactoryText } from "./text";

/** Main rejects shorter pasted samples (nexcut-local addLocalStyleText). */
const MIN_SAMPLE_CHARS = 80;

export function StylesPage() {
  const tx = useFactoryText();
  const styles = usePolled(() => api.listNexcutStyles(), 0, "local-styles");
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
        {showInitialSkeleton(styles.loading, Boolean(styles.data), styles.error ?? actionError) ? <FactorySkeleton variant="grid" className="cf-factory-skeleton-styles" /> : null}
        {styles.data && list.length === 0 ? <p className="dest-row-meta cf-empty">{tx.stylesEmpty}</p> : null}
        <div className="cf-grid">
          {list.map((style) => (
            <StyleCard key={style.name} style={style} tx={tx} onOpen={() => setOpen(style.name)} />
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
  return (
    <StyleDetail
      style={style}
      tx={tx}
      onBack={onBack}
      onUse={() => void startProjectWithStyle(style.name)}
      onDistill={() => void startAgentTask(styleDistillPrompt({ name: style.name, again: style.distilled }))}
      onReveal={onReveal}
    />
  );
}

function StyleCard({ style, tx, onOpen }: { style: NexcutLocalStyle; tx: FactoryText; onOpen: () => void }) {
  return <article className="cf-card cf-style">
    <button type="button" className="cf-style-open" aria-label={style.name} data-action="view-style" onClick={onOpen}>
      <span className="cf-card-body">
        {!style.builtin ? <span className="cf-card-tags">
          <span className={`autoedit-chip ${style.distilled ? "done" : ""}`}>{style.distilled ? tx.distilled : tx.pending}</span>
          <span className="cf-meta">{tx.samples(style.sampleCount)}</span>
        </span> : null}
        <strong className="cf-card-title">{style.name}</strong>
        {style.summary ? <span className="cf-snippet">{style.summary}</span> : null}
        {style.builtin ? <span className="cf-meta cf-builtin-mark" data-builtin-style>{tx.builtinStyle}</span> : null}
      </span>
    </button>
  </article>;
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
