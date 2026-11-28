import { useState } from "react";
import { Button, Field, Select, Textarea } from "../../components/ui";
import type { TopicCandidate } from "./discovery";
import { useDiscoveryPhase2Text, type DiscoveryPhase2Text } from "./discoveryPhase2Text";
import { useDiscoveryText } from "./discoveryText";
import { ErrorNote, Modal } from "./FactoryParts";
import { useFactoryText } from "./text";

export const feedbackCodes = ["off_direction", "already_covered", "too_difficult", "missing_resources", "unsupported_stance", "other"] as const;
type ReasonCode = typeof feedbackCodes[number];
export function feedbackReasonText(reason: string | null | undefined, tx: DiscoveryPhase2Text): string {
  if (!reason) return "";
  // Preserve phase-one free text, and accept structured reasons from older/newer servers.
  try {
    const parsed = JSON.parse(reason) as { code?: string; text?: string };
    if (parsed && feedbackCodes.includes(parsed.code as ReasonCode)) return `${tx[parsed.code as ReasonCode]}${typeof parsed.text === "string" && parsed.text ? `: ${parsed.text}` : ""}`;
  } catch { /* Legacy text or code-prefixed reason. */ }
  const code = feedbackCodes.find((value) => reason === value || reason.startsWith(`${value}:`));
  return code ? `${tx[code]}${reason.slice(code.length)}` : reason;
}
export function TopicFeedbackDialog({ item, busy, error, onSubmit, onClose }: {
  item: TopicCandidate; busy: boolean; error: unknown; onSubmit: (reason?: string) => void; onClose: () => void;
}) {
  const tx = useDiscoveryPhase2Text(), common = useDiscoveryText(), factoryTx = useFactoryText();
  const [code, setCode] = useState<ReasonCode | "">("");
  const [text, setText] = useState("");
  const close = () => { if (!busy) onClose(); };
  return <Modal title={tx.dismissTitle} tx={factoryTx} onClose={close} footer={<>
    <Button disabled={busy} onClick={close}>{common.cancel}</Button>
    <Button data-action="dismiss-no-reason" disabled={busy} onClick={() => onSubmit()}>{tx.skipReason}</Button>
    <Button variant="primary" data-action="confirm-dismiss-topic" disabled={busy || !code}
      onClick={() => onSubmit(code === "other" && text.trim() ? `other: ${text.trim()}` : code || undefined)}>{tx.confirmDismiss}</Button>
  </>}>
    <h3>{item.brief.title}</h3>
    <Field label={tx.reason}><Select data-feedback-reason aria-label={tx.reason} value={code} disabled={busy}
      onChange={(event) => setCode(event.currentTarget.value as ReasonCode | "")}>
      <option value="">{tx.noReason}</option>{feedbackCodes.map((value) => <option key={value} value={value}>{tx[value]}</option>)}
    </Select></Field>
    {code === "other" ? <Field label={tx.otherText}><Textarea data-feedback-text aria-label={tx.otherText} maxLength={200} value={text} disabled={busy}
      onChange={(event) => setText(event.currentTarget.value.slice(0, 200))} /></Field> : null}
    <p className="cf-discovery-muted">{tx.feedbackHint}</p><ErrorNote error={error} tx={factoryTx} />
  </Modal>;
}
