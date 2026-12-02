import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Panel } from "../../components/ui";
import { normalizeProjectPath } from "../../lib/sidebar-session-groups";
import { useAppStore } from "../../stores/app-store";
import { ACCOUNT_EVENT } from "../autoedit/AutoeditAccount";
import { quotedLabel, useConfiguredQuote } from "../creator/useConfiguredQuote";
import { cloud } from "./cloud";
import { currentFactory, type ContentProject, type ScriptDraft } from "./store";
import { usePolled } from "./shared";
import { isProjectAgentSession, projectAgentBinding, projectAgentScopeKey, validateProjectAgentAccount, type ProjectAgentScope } from "./projectAgent.ts";
import { workDiscussionState } from "./workDiscussion";
import { parseWorkPaidAction, type WorkPaidProposal, type WorkPaidReview } from "./workPaidActions";

const copy = {
  en: { presenter: "Presenter video proposal", edit: "Smart edit proposal", review: "Review and confirm", consent: "Review opens the Work form; it is not consent to pay. Only its separate submit button starts the paid task.", missing: "Select the required script, avatar or video in this Work first.", quote: "A current configured estimate and sufficient credits are required.", insufficient: "Insufficient credits. Top up your NexCut account before reviewing.", estimate: "Estimate only; final choices and any additional editing/model costs are shown in the Work form.", stale: "Review unavailable. Reopen this Work discussion and try again." },
  zh: { presenter: "口播视频建议", edit: "智能剪辑建议", review: "查看并确认", consent: "查看只会打开作品表单，不代表同意付费。只有在表单中单独点击提交才会开始付费任务。", missing: "请先在当前作品中选择所需文案、数字人或视频。", quote: "需要最新配置报价且积分充足才能继续。", insufficient: "积分不足，请先为 NexCut 账号充值后再查看。", estimate: "仅为预估；最终选项及额外剪辑、模型费用请在作品表单中确认。", stale: "暂时无法查看，请重新打开作品讨论后重试。" },
};

export function WorkPaidActionCards({ scope, sessionId, project, script, onReview }: { scope: ProjectAgentScope; sessionId: string; project: ContentProject; script?: ScriptDraft; onReview: (value: WorkPaidReview) => void }) {
  const messages = useAppStore(state => state.messages), running = useAppStore(state => state.runningSessions[sessionId] === true);
  // Keep only the latest intent of each kind; replayed message ids never duplicate cards.
  const proposals = new Map<string, WorkPaidProposal>();
  for (const message of messages) { const proposal = parseWorkPaidAction(message, sessionId, running); if (proposal) proposals.set(proposal.action, proposal); }
  return <div className="work-paid-actions" style={{ flex: "0 1 auto", minHeight: 0, maxHeight: "45%", overflowY: "auto" }}>{[...proposals.values()].map(proposal => <WorkPaidActionCard key={`${projectAgentScopeKey(scope)}:${sessionId}:${proposal.sourceMessageId}`} {...{ proposal, scope, project, script, onReview }} />)}</div>;
}

function WorkPaidActionCard({ proposal, scope, project, script, onReview }: { proposal: WorkPaidProposal; scope: ProjectAgentScope; project: ContentProject; script?: ScriptDraft; onReview: (value: WorkPaidReview) => void }) {
  const { i18n } = useTranslation(), tx = copy[i18n.language.startsWith("zh") ? "zh" : "en"];
  const alive = useRef(false), epoch = useRef(0), locked = useRef(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState(false);
  useEffect(() => {
    alive.current = true;
    const invalidate = () => { epoch.current++; };
    window.addEventListener(ACCOUNT_EVENT, invalidate);
    return () => { alive.current = false; epoch.current++; window.removeEventListener(ACCOUNT_EVENT, invalidate); };
  }, []);
  const avatars = usePolled(() => cloud.listAvatars(), 0, "avatars");
  const avatar = avatars.data?.find(item => item.id === project.avatarId);
  const owned = (!project.artifactAccountId || project.artifactAccountId === scope.accountId) && (!project.calendarAccountId || project.calendarAccountId === scope.accountId) && (!project.recordedVideo || project.recordedVideo.accountId === scope.accountId) && !project.calendarEntryId;
  const presenter = proposal.action === "presenter";
  const pending = presenter ? project.presenterStatus : project.editStatus;
  const idle = !pending || ["done", "completed", "failed", "cancelled"].includes(pending);
  const duration = project.durationSeconds;
  const ready = owned && idle && (presenter ? Boolean(avatar?.voiceUrl && script?.body.trim() && project.presenterMode !== "recorded")
    : Boolean((project.recordedVideo || project.presenterVideo) && project.editSetup?.preset && typeof duration === "number" && Number.isFinite(duration) && duration > 0 && duration <= 86400));
  const quote = useConfiguredQuote(presenter ? "/api/cloud/content/presenter/quote" : "/api/jobs/quote", !ready ? null : presenter
    ? { avatarId: avatar!.id, script: script!.body.trim(), language: "zh-CN" }
    : { durationSeconds: duration, trim: project.editSetup!.trim, output: project.editSetup!.output });
  const reviewInput = (value: ContentProject, draft?: ScriptDraft) => JSON.stringify(presenter
    ? [value.avatarId, value.presenterMode, draft?.body]
    : [value.recordedVideo, value.presenterVideo, value.durationSeconds, value.editSetup]);
  const signature = reviewInput(project, script), latestQuote = useRef(quote.quote);
  latestQuote.current = quote.quote;
  const current = (at: number) => {
    const state = useAppStore.getState(), latest = currentFactory().projects.find(item => item.id === scope.projectId);
    const message = state.messages.find(item => item.id === proposal.sourceMessageId);
    const checked = message && parseWorkPaidAction(message, proposal.sourceSessionId, state.runningSessions[proposal.sourceSessionId] === true);
    const latestProposal = [...state.messages].reverse().map(item => parseWorkPaidAction(item, proposal.sourceSessionId, state.runningSessions[proposal.sourceSessionId] === true)).find(item => item?.action === proposal.action);
    return alive.current && epoch.current === at && workDiscussionState().open && workDiscussionState().available && latestProposal?.sourceMessageId === proposal.sourceMessageId && state.activeSessionId === proposal.sourceSessionId && !state.selectingSessionId
      && !state.workspace?.remote && normalizeProjectPath(state.workspace?.path) === scope.workspacePath
      && isProjectAgentSession(state.sessions.find(item => item.id === proposal.sourceSessionId), scope)
      && !!latest && projectAgentBinding(latest, scope)?.sessionId === proposal.sourceSessionId && checked?.action === proposal.action;
  };
  const review = async () => {
    if (locked.current || !ready || !quote.quote || quote.quote.sufficient === false) return;
    const at = epoch.current, quoted = quote.quote, isCurrent = () => current(at);
    if (!isCurrent()) return;
    locked.current = true; setBusy(true); setError(false);
    try {
      await validateProjectAgentAccount(scope, isCurrent);
      const latest = currentFactory().projects.find(item => item.id === scope.projectId);
      const draft = currentFactory().scripts.find(item => item.id === latest?.scriptId);
      if (isCurrent() && latest && latestQuote.current === quoted && signature === reviewInput(latest, draft)) onReview({ proposal, projectId: scope.projectId, accountId: scope.accountId, scopeKey: projectAgentScopeKey(scope), isCurrent });
    } catch { if (isCurrent()) setError(true); }
    finally { locked.current = false; if (isCurrent()) setBusy(false); }
  };
  return <div data-work-paid-action={proposal.action}><Panel className="work-consent-card">
    <strong>{tx[proposal.action]}</strong><p>{tx.consent}</p>
    <small>{!ready ? tx.missing : quote.quote?.sufficient === false ? tx.insufficient : quote.quote ? tx.estimate : tx.quote}</small>
    {error ? <p role="alert">{tx.stale}</p> : null}
    <Button size="sm" data-action="review-paid-action" disabled={busy || !ready || !quote.quote || quote.quote.sufficient === false} onClick={() => void review()}>{quotedLabel(tx.review, quote.quote, i18n.language)}</Button>
  </Panel></div>;
}
