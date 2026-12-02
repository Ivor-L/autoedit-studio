import { useRef, useState } from "react";
import { Badge, Button, Textarea } from "../../components/ui";
import { ErrorNote } from "./FactoryParts";
import type { Sourced } from "./profiles";
import { useProfileGenerationText } from "./profileGenerationText";
import { useFactoryText } from "./text";

/** Editing a proposed field is explicit. Its saved provenance becomes user, including removal. */
export function ProfileSourcedField({ entry, onChange, label }: { entry: Sourced; label: string; onChange: (next: Sourced) => Promise<unknown> }) {
  const tx = useProfileGenerationText(), common = useFactoryText();
  const [editing, setEditing] = useState(false), [text, setText] = useState(entry.text), [busy, setBusy] = useState(false), [error, setError] = useState<unknown>(null);
  const locked = useRef(false);
  const save = async (value: string) => {
    if (locked.current) return; locked.current = true; setBusy(true); setError(null);
    try { await onChange({ text: value.trim(), source: "user" }); setEditing(false); }
    catch (value) { setError(value); }
    finally { locked.current = false; setBusy(false); }
  };
  return <div className="cf-profile-sourced" data-sourced-field={label}>
    {editing ? <><Textarea aria-label={label} rows={2} maxLength={2000} value={text} disabled={busy} onChange={event => setText(event.currentTarget.value)} />
      <div className="work-actions"><Button size="sm" disabled={busy} data-action="save-generated-field" onClick={() => void save(text)}>{tx.save}</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => setEditing(false)}>{tx.cancel}</Button></div></>
      : <><span>{entry.text || "—"}</span>{entry.text && entry.source === "inferred" ? <Badge>{tx.inferred}</Badge> : entry.text && entry.source === "link" ? <Badge>{tx.grounded}</Badge> : null}
      {entry.source !== "user" && entry.text && <div className="cf-profile-field-actions"><Button size="sm" variant="ghost" data-action="edit-generated-field" onClick={() => { setText(entry.text); setEditing(true); }}>{tx.edit}</Button><Button size="sm" variant="ghost" data-action="remove-generated-field" disabled={busy} onClick={() => void save("")}>{tx.remove}</Button></div>}</>}
    <ErrorNote error={error} tx={common} />
  </div>;
}
