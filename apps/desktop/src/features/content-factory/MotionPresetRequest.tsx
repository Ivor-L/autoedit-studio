import { useEffect, useRef, useState } from "react";
import { Button, Field, Input, Textarea } from "../../components/ui";
import type { BreakdownRequest } from "../autoedit/engine";
import { usableBreakdown } from "./breakdown";
import type { Inspiration } from "./cloud";
import { ErrorNote, Modal } from "./FactoryParts";
import { useIterationText } from "./iterationText";
import { reconcileMotionPreset, retainedPresetRequest, safePresetRequest, submitMotionPreset } from "./motionPresetRequests";
import { belongsToProfile, profileScope, scopeIsCurrent } from "./profileScope";
import { useProfileScope } from "./profileStore";
import { useFactoryText } from "./text";

export function MotionPresetRequest({ item, onClose }: { item: Inspiration; onClose: () => void }) {
  const tx = useIterationText(), common = useFactoryText(), scope = useProfileScope();
  const [owner] = useState(profileScope), alive = useRef(true), lock = useRef(false);
  const [initial] = useState(() => {
    try { return { retained: retainedPresetRequest(owner, item.id), error: null }; }
    catch { return { retained: null, error: tx.presetError }; }
  });
  const visual = usableBreakdown(item) ? item.breakdown.visual : undefined;
  const [url, setUrl] = useState(initial.retained?.url ?? (safePresetRequest({ url: item.sourceUrl || "", note: "" }) ? item.sourceUrl! : ""));
  const [note, setNote] = useState(initial.retained?.note ?? (visual ? `${visual.cuts} / ${visual.avgShotSec}s · ${visual.subtitleStyle}\n${visual.notes.join("\n")}`.slice(0, 500) : ""));
  const [uncertain, setUncertain] = useState(!!initial.retained), [busy, setBusy] = useState(false), [retry, setRetry] = useState(false);
  const [receipt, setReceipt] = useState<BreakdownRequest | null>(null), [error, setError] = useState<unknown>(initial.error);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const current = () => alive.current && scopeIsCurrent(owner);
  if (!scopeIsCurrent(owner) || !belongsToProfile(item, scope) || !usableBreakdown(item) || item.breakdown.profileId !== scope.profileId || !visual) return null;
  const input = { url: url.trim(), note: note.trim() }, valid = safePresetRequest(input);
  const submit = async () => {
    if (lock.current || !current() || receipt || !valid || initial.error) return;
    lock.current = true; setBusy(true); setError(null);
    try {
      if (uncertain) {
        const found = await reconcileMotionPreset(owner, item.id, input, current);
        if (current()) { setReceipt(found); setUncertain(false); setRetry(!found); }
      } else {
        // The non-idempotent endpoint must be considered uncertain until validated.
        setUncertain(true);
        const found = await submitMotionPreset(owner, item.id, input, current);
        if (current()) { setReceipt(found); setUncertain(false); }
      }
    } catch (err) { if (current()) { setUncertain(true); setError(err instanceof Error && err.message !== "Invalid preset request receipt" ? err : tx.presetError); } }
    finally { lock.current = false; if (current()) setBusy(false); }
  };
  return <Modal title={tx.makeMotionPreset} tx={common} onClose={onClose} footer={<>
    <Button onClick={onClose}>{common.close}</Button>
    {!receipt ? <Button variant="primary" data-action="submit-motion-preset" disabled={busy || !valid || !!initial.error} onClick={() => void submit()}>{uncertain ? tx.presetReconcile : tx.presetSubmit}</Button> : null}
  </>}>
    <div className="iteration-preset-form">
      <Field label={tx.presetUrl}><Input data-preset-url value={url} maxLength={500} disabled={busy || uncertain || !!receipt} onChange={e => setUrl(e.currentTarget.value)} /></Field>
      <Field label={tx.presetNote}><Textarea data-preset-note value={note} maxLength={500} disabled={busy || uncertain || !!receipt} onChange={e => setNote(e.currentTarget.value)} /></Field>
      {!valid ? <p role="note">{tx.presetInvalid}</p> : null}
      <ErrorNote error={error} tx={common} />
      {uncertain ? <p role="status">{tx.presetUncertain}</p> : retry ? <p role="status">{tx.presetRetry}</p> : null}
      {receipt ? <div role="status" data-preset-receipt={receipt.id}><p>{receipt.status === "pending" ? tx.presetPending : tx.presetObserved}</p><p>{tx.presetReceipt}: {receipt.id} · {tx.presetStatuses[receipt.status]}</p></div> : null}
    </div>
  </Modal>;
}
