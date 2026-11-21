// 文案: local script drafts on the left, the editor (with AI generation) on the right.
import { useEffect, useState } from "react";
import { Button } from "../../components/ui";
import { IconPlus } from "../../components/icons";
import { api } from "../../lib/api";
import { shortTime } from "./contentModel";
import { ConfirmDelete, ErrorNote, Modal, PageHead } from "./FactoryParts";
import { createScriptDraft } from "./flows";
import { ScriptEditor } from "./ScriptEditor";
import { usePolled } from "./shared";
import { deleteScript, takeFactoryFocus, useFactory, type ScriptDraft } from "./store";
import { useFactoryText, type FactoryText } from "./text";

export function ScriptsPage() {
  const tx = useFactoryText();
  const { state, focus, status } = useFactory();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const styles = usePolled(() => api.listNexcutStyles());
  const styleNames = (styles.data ?? []).filter((item) => item.distilled).map((item) => item.name);
  // Opened from another page (写文案 / 用它写文案): select that draft once, then drop the focus.
  useEffect(() => {
    if (!focus.scriptId) return;
    const taken = takeFactoryFocus();
    if (taken.scriptId) setSelectedId(taken.scriptId);
  }, [focus.scriptId]);
  const wanted = focus.scriptId ?? selectedId;
  const selected = state.scripts.find((item) => item.id === wanted) ?? state.scripts[0] ?? null;
  return (
    <div className="route-scroll">
      <div className="page-frame autoedit-frame-wide">
        <PageHead title={tx.scriptsTitle}>
          <Button variant="primary" onClick={() => setCreating(true)}>
            <IconPlus size={14} aria-hidden /> {tx.newScript}
          </Button>
        </PageHead>
        <ErrorNote error={status.error} tx={tx} />
        <div className="cf-scripts">
          <nav className="cf-script-list" aria-label={tx.scriptsTitle}>
            {state.scripts.length === 0 ? <p className="dest-row-meta">{tx.scriptsEmpty}</p> : null}
            {state.scripts.map((item) => (
              <ScriptRow
                key={item.id}
                item={item}
                active={item.id === selected?.id}
                tx={tx}
                onOpen={() => setSelectedId(item.id)}
              />
            ))}
          </nav>
          {selected ? (
            <ScriptEditor key={selected.id} draft={selected} projects={state.projects} styleNames={styleNames} tx={tx} />
          ) : (
            <div className="cf-scripts-empty">
              <Button variant="primary" onClick={() => setCreating(true)}>
                <IconPlus size={14} aria-hidden /> {tx.newScript}
              </Button>
            </div>
          )}
        </div>
      </div>
      {creating ? (
        <NewScriptModal
          tx={tx}
          onClose={() => setCreating(false)}
          onCreate={(title) => {
            setCreating(false);
            void createScriptDraft({ title }).then((draft) => setSelectedId(draft.id));
          }}
        />
      ) : null}
    </div>
  );
}

function ScriptRow({ item, active, tx, onOpen }: { item: ScriptDraft; active: boolean; tx: FactoryText; onOpen: () => void }) {
  return (
    <div className={`cf-script-row ${active ? "active" : ""}`}>
      <button type="button" className="cf-script-open" aria-current={active ? "true" : undefined} onClick={onOpen}>
        <strong>{item.title || tx.untitled}</strong>
        <span>{shortTime(item.updatedAt)}</span>
      </button>
      <div className="cf-row-actions">
        <ConfirmDelete tx={tx} compact onConfirm={() => deleteScript(item.id)} />
      </div>
    </div>
  );
}

function NewScriptModal({ tx, onClose, onCreate }: { tx: FactoryText; onClose: () => void; onCreate: (title: string) => void }) {
  const [title, setTitle] = useState("");
  return (
    <Modal
      title={tx.newScript}
      tx={tx}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{tx.cancel}</Button>
          <Button variant="primary" onClick={() => onCreate(title.trim())}>{tx.create}</Button>
        </>
      }
    >
      <label className="autoedit-field">
        <span>{tx.scriptTitle}</span>
        <input
          className="autoedit-input"
          autoFocus
          placeholder={tx.scriptTitlePh}
          value={title}
          onChange={(event) => setTitle(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) onCreate(title.trim());
          }}
        />
      </label>
    </Modal>
  );
}
