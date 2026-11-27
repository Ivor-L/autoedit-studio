import { factoryText } from "../content-factory/text";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { UiMessage } from "@pi-desktop/shared";
import { Button, Panel } from "../../components/ui";
import { useSlotSessionId } from "../../plugins/renderer-slots/use-slots";
import { ACCOUNT_EVENT } from "../autoedit/AutoeditAccount";
import { EditOptions, useEditChoices } from "../autoedit/EditOptions";
import { useAutoeditText } from "../autoedit/text";
import { currentFactory, useFactory } from "../content-factory/store";
import { CREATOR_SHELL } from "./shell";
import { useArtifactAccount } from "./WorkArtifactCards";
import { type ArtifactScope } from "./workArtifacts";
import { CreatorError } from "./CreatorError";
import { useConfiguredQuote, quotedLabel, quoteCopy } from "./useConfiguredQuote";

export { parseEditProposal } from "./chatEdit";
import { parseEditProposal, submitChatEdit, editProposalKey, hasEditProposal, type EditProposal } from "./chatEdit";

export function ChatEditProposal({ message }: { message: UiMessage }) {
  const proposal = parseEditProposal(message), sessionId = useSlotSessionId();
  if (!CREATOR_SHELL || !proposal || !sessionId) return null;
  return <AccountProposal proposal={proposal} sessionId={sessionId} />;
}
function AccountProposal({ proposal, sessionId }: { proposal: EditProposal; sessionId: string }) {
  const accountId = useArtifactAccount();
  return accountId ? <Proposal key={`${accountId}:${sessionId}`} proposal={proposal} scope={{ accountId, sessionId }} /> : null;
}
function Proposal({ proposal, scope }: { proposal: EditProposal; scope: ArtifactScope }) {
  const { i18n } = useTranslation(); const atx = useAutoeditText(), tx = quoteCopy(i18n.language);
  const edit = useEditChoices(), { choices } = edit;
  const estimate = useConfiguredQuote("/api/jobs/quote", { durationSeconds: proposal.durationSeconds, trim: choices.trim, output: choices.output });
  const [error, setError] = useState<unknown>(null), [busy, setBusy] = useState(false), [submitted, setSubmitted] = useState(false);
  const locked = useRef(false), epoch = useRef(0);
  const proposalKey = editProposalKey(scope, proposal);
  useFactory();
  useEffect(() => {
    const invalidate = () => { epoch.current++; }; window.addEventListener(ACCOUNT_EVENT, invalidate);
    return () => { invalidate(); window.removeEventListener(ACCOUNT_EVENT, invalidate); };
  }, []);
  const unresolved = currentFactory().projects.some(project => hasEditProposal(project, proposalKey));
  const submit = async () => {
    if (locked.current || !choices.preset || !estimate.quote || unresolved) return;
    locked.current = true; setBusy(true); setError(null);
    const at = epoch.current, current = () => at === epoch.current;
    try {
      await submitChatEdit(scope, proposal, { ...choices }, current);
      if (current()) setSubmitted(true);
    } catch (failure) { if (current()) setError(failure); }
    finally { locked.current = false; if (current()) setBusy(false); }
  };
  const title = i18n.language.startsWith("zh") ? "确认剪辑选项" : "Confirm editing options";
  const sent = i18n.language.startsWith("zh") ? "已提交或等待确认结果，请在作品中查看；不会自动重发。" : "Submitted or awaiting confirmation. Check the Work; this proposal will not replay.";
  return <div data-chat-edit-proposal><Panel className="work-artifact-card">
    <strong>{title}</strong><EditOptions state={edit} tx={atx} compact />
    <small>{estimate.quote ? tx.separate : estimate.error ? tx.unavailable : tx.waiting}</small>
    <small>{factoryText(i18n.language).editCloudDisclosure}</small>
    {submitted || unresolved ? <p role="status">{sent}</p> : <Button variant="primary" disabled={busy || !choices.preset || !estimate.quote} data-action="confirm-chat-edit" onClick={() => void submit()}>{quotedLabel(atx.start, estimate.quote, i18n.language)}</Button>}
    <CreatorError error={error} />
  </Panel></div>;
}
