import { useEffect, useRef, useState } from "react";
import { Button, Textarea } from "../../components/ui";
import { breakdownClient, checkedBreakdownAdmission } from "./breakdown";
import type { Inspiration } from "./cloud";
import { ErrorNote, Modal } from "./FactoryParts";
import { useIterationText } from "./iterationText";
import { LinkCreditActions } from "./LinkCreditActions";
import { profileScope, scopeIsCurrent } from "./profileScope";
import { useProfileScope } from "./profileStore";
import { checkedSourceCard, sourceRunning } from "./sourceBoard";
import { useFactoryText } from "./text";

/** Read/render never authorizes work. Each mutation is a separate explicit user action. */
export function SourceCardActions({ source, onChanged }: { source: Inspiration; onChanged: () => void }) {
  const tx = useIterationText(), common = useFactoryText(), scope = useProfileScope();
  const [busy, setBusy] = useState(false), [error, setError] = useState<unknown>(null);
  const [supplementing, setSupplementing] = useState(false), [text, setText] = useState("");
  const alive = useRef(true), locked = useRef(false), epoch = useRef(0);
  useEffect(() => { alive.current = true; return () => { alive.current = false; epoch.current++; }; }, []);
  useEffect(() => { epoch.current++; setError(null); setBusy(false); setSupplementing(false); setText(""); }, [scope.epoch, source.id]);
  const action = async (kind: "cancel" | "retry" | "supplement") => {
    if (locked.current || !scopeIsCurrent(scope)) return;
    if (kind === "cancel" ? !sourceRunning(source) : kind === "retry" ? source.breakdownStatus !== "failed"
      : !["failed", "no_content"].includes(source.breakdownStatus || "") || !text.trim() || text.length > 20000) return;
    const owner = profileScope(), at = epoch.current;
    locked.current = true; setBusy(true); setError(null);
    try {
      if (kind === "cancel") checkedSourceCard((await breakdownClient.cancel(source.id)).inspiration, source.id);
      else {
        const result = kind === "retry" ? await breakdownClient.start(source.id) : await breakdownClient.supplement(source.id, text.trim());
        checkedBreakdownAdmission(result, source.id); checkedSourceCard(result.inspiration, source.id);
      }
      if (alive.current && at === epoch.current && scopeIsCurrent(owner)) { setSupplementing(false); onChanged(); }
    } catch (failure) { if (alive.current && at === epoch.current && scopeIsCurrent(owner)) setError(failure); }
    finally { locked.current = false; if (alive.current && at === epoch.current && scopeIsCurrent(owner)) setBusy(false); }
  };
  if (source.breakdownStatus === "credits") return <LinkCreditActions sourceId={source.id} onChanged={onChanged} />;
  const canSupplement = source.breakdownStatus === "no_content" || source.breakdownStatus === "failed";
  return <>
    <div className="iteration-topic-actions iteration-source-actions">
      {sourceRunning(source) ? <Button size="sm" disabled={busy} data-action="cancel-source" onClick={() => void action("cancel")}>{tx.cancel}</Button> : null}
      {source.breakdownStatus === "failed" ? <Button size="sm" disabled={busy} data-action="retry-source" onClick={() => void action("retry")}>{tx.retry}</Button> : null}
      {canSupplement ? <Button size="sm" disabled={busy} data-action="supplement-source" onClick={() => { if (scopeIsCurrent(scope)) setSupplementing(true); }}>{tx.supplement}</Button> : null}
    </div>
    <ErrorNote error={supplementing ? null : error} tx={common} />
    {supplementing ? <Modal title={tx.supplement} tx={common} onClose={() => { if (!busy) setSupplementing(false); }} footer={<>
      <Button disabled={busy} onClick={() => setSupplementing(false)}>{tx.cancel}</Button>
      <Button variant="primary" disabled={busy || !text.trim() || text.length > 20000} data-action="submit-source-supplement" onClick={() => void action("supplement")}>{tx.confirm}</Button>
    </>}>
      <ErrorNote error={error} tx={common} />
      <Textarea aria-label={tx.supplement} value={text} maxLength={20000} disabled={busy} onChange={event => setText(event.currentTarget.value)} />
    </Modal> : null}
  </>;
}
