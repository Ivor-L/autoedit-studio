import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { Button } from "../../components/ui";
import { ACCOUNT_EVENT } from "../autoedit/AutoeditAccount";
import type { Inspiration } from "./cloud";
import { sourceAsrConsent, type SourceConsentState } from "./sourceAsrConsent";
import type { FactoryText } from "./text";

/** Per-source only. Source/account changes discard quotes; read-only inspection has no actions. */
export function SourceTranscriptionConsent({ item, tx, readOnly = false }: { item: Inspiration; tx: FactoryText; readOnly?: boolean }) {
  const scope = JSON.stringify([item.id, item.transcriptCloudAuthorization, item.transcriptStatus, item.transcriptModel, item.transcriptExecution, item.platform, item.mediaType, item.sourceUrl, item.videoUrl, readOnly]);
  const current = useRef(scope); current.current = scope;
  const isCurrent = useCallback(() => current.current === scope, [scope]);
  if (readOnly) return <p className="cf-note">{tx.cloudTranscriptReadOnly}</p>;
  return <Consent key={scope} item={item} tx={tx} current={isCurrent} />;
}
function Consent({ item, tx, current }: { item: Inspiration; tx: FactoryText; current: () => boolean }) {
  const [state, setState] = useState<SourceConsentState>({ status: "idle", quote: null });
  const flow = useRef<ReturnType<typeof sourceAsrConsent> | null>(null);
  useLayoutEffect(() => {
    const controller = sourceAsrConsent(item.id, undefined, setState, current);
    flow.current = controller;
    const changed = () => controller.invalidate();
    window.addEventListener(ACCOUNT_EVENT, changed);
    return () => { controller.dispose(); flow.current = null; window.removeEventListener(ACCOUNT_EVENT, changed); };
  }, [item.id, current]);
  return <SourceConsentView sourceId={item.id} tx={tx} state={state} onReview={() => void flow.current?.review()}
    onConfirm={() => void flow.current?.confirm()} onCancel={() => flow.current?.invalidate()} />;
}

export function SourceConsentView({ sourceId, tx, state, onReview, onConfirm, onCancel }: {
  sourceId: string; tx: FactoryText; state: SourceConsentState; onReview: () => void; onConfirm: () => void; onCancel: () => void;
}) {
  const busy = state.status === "loading" || state.status === "authorizing";
  const messages = { idle: tx.cloudTranscriptOptional, loading: tx.cloudTranscriptLoading, review: "", authorizing: tx.cloudTranscriptAuthorizing,
    authorized: tx.cloudTranscriptAuthorized, unavailable: tx.cloudTranscriptUnavailable, changed: tx.cloudTranscriptChanged,
    credits: tx.cloudTranscriptCredits, login: tx.loginHint };
  return <div data-source-asr={sourceId}>
    <p className="cf-note" role="status">{messages[state.status]}</p>
    {state.status === "review" && state.quote ? <>
      <p className="cf-note">{tx.cloudTranscriptDisclosure(state.quote.maxCredits, state.quote.unitCredits)}</p>
      <Button variant="primary" data-action="authorize-source-asr" onClick={onConfirm}>{tx.cloudTranscriptConfirm}</Button>
      <Button data-action="cancel-source-asr" onClick={onCancel}>{tx.cancel}</Button>
    </> : state.status !== "authorized" ? <Button disabled={busy} data-action="quote-source-asr" onClick={onReview}>{tx.cloudTranscriptQuote}</Button> : null}
  </div>;
}
