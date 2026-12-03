import { useEffect, useRef, useState } from "react";
import { Badge, Button, Textarea } from "../../components/ui";
import { ErrorNote } from "./FactoryParts";
import { useFactoryText } from "./text";
import { PORTRAIT_DIMENSIONS, useProfilePortraitText, type PortraitDimension, type PortraitParagraph, type ProfilePortrait } from "./profilePortraitModel";

/** Six readable dimensions; explicit paragraph edits are the only write boundary here. */
export function ProfilePortraitView({ portrait, onChange }: { portrait: ProfilePortrait; onChange: (dimension: PortraitDimension, block: number, paragraph: number, value: PortraitParagraph) => Promise<void> }) {
  const tx = useProfilePortraitText();
  return <article className="cf-profile-portrait" aria-label={tx.title} data-profile-portrait>
    {PORTRAIT_DIMENSIONS.map(dimension => <section key={dimension} data-profile-dimension={dimension}>
      <h3>{tx.dimensions[dimension]}</h3>
      {dimension === "memory" ? <p className="cf-portrait-memory-note">{tx.memoryHint}</p> : null}
      {portrait[dimension].map((block, bi) => <div key={`${bi}:${block.title}`} className="cf-portrait-block"><h4>{block.title}</h4>
        {block.paragraphs.map((paragraph, pi) => <Paragraph key={`${pi}:${paragraph.text}:${paragraph.source}`} paragraph={paragraph} label={`${tx.dimensions[dimension]} · ${block.title} · ${pi + 1}`}
          onChange={value => onChange(dimension, bi, pi, value)} />)}
      </div>)}
    </section>)}
  </article>;
}
function Paragraph({ paragraph, label, onChange }: { paragraph: PortraitParagraph; label: string; onChange: (value: PortraitParagraph) => Promise<void> }) {
  const tx = useProfilePortraitText(), common = useFactoryText();
  const [editing, setEditing] = useState(false), [draft, setDraft] = useState(paragraph.text), [busy, setBusy] = useState(false), [error, setError] = useState<unknown>(null);
  const locked = useRef(false), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const save = async () => {
    if (locked.current || !draft.trim()) return;
    locked.current = true; setBusy(true); setError(null);
    try { await onChange({ text: draft.trim(), source: "user", evidenceRefs: [] }); if (alive.current) setEditing(false); }
    catch (err) { if (alive.current) setError(err); }
    finally { locked.current = false; if (alive.current) setBusy(false); }
  };
  return <div className="cf-portrait-paragraph" data-portrait-source={paragraph.source}>
    {editing ? <><Textarea rows={5} maxLength={2000} aria-label={label} value={draft} disabled={busy} onChange={event => setDraft(event.currentTarget.value)} />
      <div className="work-actions"><Button size="sm" data-action="save-portrait-paragraph" disabled={busy || !draft.trim()} onClick={() => void save()}>{tx.save}</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => { setEditing(false); setDraft(paragraph.text); setError(null); }}>{tx.cancel}</Button></div></>
      : <><p>{paragraph.text}</p><div className="cf-portrait-provenance"><Badge>{tx.sources[paragraph.source]}</Badge><Button size="sm" variant="ghost" data-action="edit-portrait-paragraph" aria-label={`${tx.edit} · ${label}`} onClick={() => { setDraft(paragraph.text); setEditing(true); }}>{tx.edit}</Button></div></>}
    <ErrorNote error={error} tx={common} />
  </div>;
}
