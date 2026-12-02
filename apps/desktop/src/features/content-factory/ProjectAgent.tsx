import { useEffect, useId, useLayoutEffect, useRef, useState, type MouseEvent, type KeyboardEvent, type CSSProperties } from "react";
import { flushSync } from "react-dom";
import { useTranslation } from "react-i18next";
import { Composer } from "../../components/Composer";
import { SessionPane } from "../../components/SessionPane";
import { Button } from "../../components/ui";
import { IconRefresh, IconMic, IconListChecks, IconTextSelect, IconChat } from "../../components/icons";
import { api } from "../../lib/api";
import { normalizeProjectPath } from "../../lib/sidebar-session-groups";
import { useAppStore, type AppState } from "../../stores/app-store";
import { ACCOUNT_EVENT } from "../autoedit/AutoeditAccount";
import { currentFactory, patchProject, type ContentProject, type PublishCopy, type ScriptDraft, type WorkStage } from "./store";
import type { ScriptVersion } from "./cloud";
import { checkScript, describeScriptIssue, type ScriptCheckResult } from "./scriptCheck";
import {
  importProjectAgentRevision, isProjectAgentRevisionImported, isProjectAgentSession,
  openProjectDiscussion, parseProjectAgentPublish, parseProjectAgentRevision, projectAgentBinding, ProjectAgentError,
  projectAgentPublishKey, projectAgentRevisionKey, projectAgentScopeKey, projectAgentPrompt, projectStageQuickActions,
  quickActionRequest, sendProjectFeedback, stopFailedWriteForRetry, validateProjectAgentAccount, beginWriteRequest, decideWriteResult, needsScriptBody,
  parseProjectAgentTopic, type ProjectAgentPublish, type ProjectAgentScope, type ProjectAgentRevision, type ProjectQuickAction,
} from "./projectAgent.ts";
import { setWorkDiscussionAvailable, setWorkDiscussionOpen, useWorkDiscussion } from "./workDiscussion";
import { dockWidth, recordWorkStep, shouldStartWorkWriting, workTopic } from "./WorkModel";
import { useWorkText } from "./workText";
import { loadProjectContext, writingCheckPolicy } from "./projectContext";
import { WorkStyleSuggestions } from "./WorkStyleSuggestions";
import "./project-agent.css";
import { selectPackaging } from "./packagingPicks";
import { prepareWorkWorkspace } from "./workWorkspace";
import { WorkPaidActionCards } from "./WorkPaidActionCards";
import type { WorkPaidReview } from "./workPaidActions";
import { applyWriteProgress } from "./writeProgress";
import { useDiscussionUnread } from "./discussionUnread";
import { CalendarWorkRunCard } from "./CalendarWorkRunCard";
import { ownsWriteReply, consumeWriteTurn, revokeWriteTurn } from "./writeTurn";
import { saveWorkTopicCandidates } from "./workTopicEditing";
import { parseWorkTopicCandidates } from "./workTopicCandidates";
import { applyWorkTopicProposal } from "./workTopicEditing";
import { findFailedFormatWriteResult, decideWriteRecovery, writeFormatFeedback, WRITE_INACTIVITY_MS } from "./writeRecovery";

const copy = {
  en: {
    feedback: "Feedback on this draft", placeholder: "What should change? Or ask for diagnosis only…", send: "Send feedback", open: "AI discussion", reopen: "Open discussion",
    title: "Work discussion", close: "Close discussion", hint: "Optional · uses your normal Agent model and approvals; model usage may be charged. Opening sends nothing.",
    shared: "Your discussion keeps its draft and selected model when closed.",
    waiting: "Discussion suspended. Reopen to validate this work and account.", add: "Add revision to options", added: "Added to options", candidates: "Revised options — not applied",
    login: "Sign in to NexCut before opening this work's discussion.", workspace: "The creation space is unavailable. Go back and retry.",
    stale: "Discussion paused. Reopen to continue.", unavailable: "This discussion is unavailable. Try again.",
    admission: "Feedback was not accepted. Your text is kept; check the Agent model, pending approvals or error and retry.", failure: "Unable to open/send. Your feedback is kept. Try again.", busy: "Working…",
    quick: { topic: "Generate topic", angle: "Change angle", write: "Write script", speak: "Speak naturally", review: "Review", publish: "Titles & opening" }, quickLabel: "Quick polish",
    savePublish: "Save to Work", savedPublish: "Saved", publishCandidates: "Publishing text — not saved",
    unread: "New message", publishTitle: "Publishing text", titles: "Titles", covers: "Cover text", openings: "Openings", copy: "Copy", copied: "Copied",
  },
  zh: {
    feedback: "对当前文案的反馈", placeholder: "哪里需要调整？也可以只要求诊断…", send: "发送反馈", open: "AI 讨论", reopen: "打开讨论",
    title: "作品讨论", close: "关闭讨论", hint: "可选 · 使用正常 Agent 模型和审批，模型调用可能产生费用。仅打开不会发送。",
    shared: "关闭后保留讨论草稿和所选模型。",
    waiting: "讨论已暂停，请重新打开以校验作品与账号。", add: "添加到文案选项", added: "已添加到选项", candidates: "修改建议 — 尚未应用",
    login: "请先登录 NexCut，再打开此作品的讨论。", workspace: "创作空间暂不可用，请返回后重试。",
    stale: "讨论已暂停，请重新打开。", unavailable: "此讨论暂不可用，请重试。",
    admission: "反馈未被接受，已保留输入。请检查 Agent 模型、待审批事项或错误后重试。", failure: "打开或发送失败，反馈已保留，请重试。", busy: "处理中…",
    quick: { topic: "生成选题", angle: "换角度", write: "写文案", speak: "说人话", review: "体检", publish: "标题和开头" }, quickLabel: "一键精修",
    savePublish: "保存到作品", savedPublish: "已保存", publishCandidates: "发布文字 — 尚未保存",
    unread: "新消息", publishTitle: "发布文字", titles: "标题", covers: "封面文字", openings: "开头", copy: "复制", copied: "已复制",
  },
};

export interface ProjectAgentProps {
  onTopicState?: (state: "idle" | "running" | "failed") => void;
  stage?: WorkStage;
  project: ContentProject;
  /** Current reference draft; sending resolves the latest persisted project/script again. */
  script?: ScriptDraft;
  /** Parent-built current titles/style/materials context. It is untrusted reference data. */
  context: string;
  /** Append a candidate only. Never replace the selected script from this callback. */
  onRevision?: (version: ScriptVersion) => void;
  onPaidAction?: (review: WorkPaidReview) => void;
  /** Settings for a write run started by the 写文案 button. */
  writeInput?: () => { durationSeconds: number; charsPerSecond?: number; platforms?: string[]; styleName?: string; requirement?: string };
  /** Take in the answer to this Work's pending write run (select it and keep its notes). */
  onAdopt?: (revision: ProjectAgentRevision, publish: ProjectAgentPublish | null, check: ScriptCheckResult) => void;
  /** Transcript of the Work's reference video, for the copy check. */
  reference?: string;
  command?: { id: number; action: ProjectQuickAction };
  onCommandDone?: (id: number) => void;
}

export function ProjectAgent({ stage = "script", project, script, context, onRevision, writeInput, onAdopt, reference, command, onCommandDone, onPaidAction, onTopicState }: ProjectAgentProps) {
  const { i18n } = useTranslation();
  const zh = i18n.language.startsWith("zh");
  const tx = copy[zh ? "zh" : "en"];
  const wtx = useWorkText();
  const [width, setWidth] = useState(420);
  const commandSeen = useRef(0);
  const openingFor = useRef("");
  const suspended = useRef(false);
  const pendingAction = useRef<{ action: ProjectQuickAction; before: Set<string>; topicSignature?: string; replyTo?: { sessionId: string; userMessageId: string }; retried?: boolean } | null>(null);
  const workspace = useAppStore((state) => state.workspace?.remote ? null : normalizeProjectPath(state.workspace?.path));
  const runtimeError = useAppStore((state) => state.error);
  const activeId = useAppStore((state) => state.activeSessionId);
  const selectingId = useAppStore((state) => state.selectingSessionId);
  const messages = useAppStore((state) => state.messages);
  const running = useAppStore((state) => activeId ? state.runningSessions[activeId] === true : false);
  const sessions = useAppStore((state) => state.sessions);
  const [accountId, setAccountId] = useState<string | null>(null);
  const { open } = useWorkDiscussion();
  const setOpen = setWorkDiscussionOpen;
  const [bound, setBound] = useState<{ key: string; id: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, redraw] = useState(0);
  const mounted = useRef(false), epoch = useRef(0), locked = useRef(false), account = useRef<string | null>(null);
  const latest = useRef({ projectId: project.id, workspace, context });
  latest.current = { projectId: project.id, workspace, context };
  const panel = useRef<HTMLElement>(null);
  const replaying = useRef(false), checking = useRef(false);
  const titleId = useId();
  const scope: ProjectAgentScope | null = accountId && workspace ? { accountId, workspacePath: workspace, projectId: project.id } : null;
  const key = scope ? projectAgentScopeKey(scope) : "";

  // No task/session creation here. An account event suspends BEFORE its async read.
  useEffect(() => {
    mounted.current = true;
    let request = 0;
    const read = async () => {
      const token = ++request;
      suspended.current = true;
      epoch.current++;
      account.current = null;
      flushSync(() => { setAccountId(null); setBound(null); });
      try {
        const value = await api.nexcutAccountStatus();
        if (!mounted.current || token !== request) return;
        account.current = value.loggedIn ? value.user?.id ?? null : null;
        setAccountId(account.current);
      } catch { /* Fail closed, never retain a stale account identity. */ }
    };
    // Initial read need not force a React flush from inside an effect.
    void api.nexcutAccountStatus().then((value) => {
      if (!mounted.current || request !== 0) return;
      account.current = value.loggedIn ? value.user?.id ?? null : null;
      setAccountId(account.current);
    }).catch(() => {});
    window.addEventListener(ACCOUNT_EVENT, read);
    return () => { mounted.current = false; epoch.current++; request++; account.current = null; window.removeEventListener(ACCOUNT_EVENT, read); };
  }, []);

  useLayoutEffect(() => {
    epoch.current++;
    pendingAction.current = null;
    onTopicState?.("idle");
    setBound(null); setError(null);
  }, [project.id, workspace, accountId]);
  // The shell's panel button may open this Work's discussion only while the Work page is shown.
  useEffect(() => {
    setWorkDiscussionAvailable(true);
    return () => setWorkDiscussionAvailable(false);
  }, []);
  useLayoutEffect(() => {
    if (bound && activeId !== bound.id) { suspended.current = true; epoch.current++; setBound(null); }
  }, [activeId, bound]);

  const guardFor = (captured: ProjectAgentScope, generation: number) => () => mounted.current
    && epoch.current === generation && account.current === captured.accountId
    && latest.current.projectId === captured.projectId && latest.current.workspace === captured.workspacePath
    && !useAppStore.getState().workspace?.remote
    && normalizeProjectPath(useAppStore.getState().workspace?.path) === captured.workspacePath;
  const live = !!scope && bound?.key === key && bound.id === activeId && !selectingId
    && isProjectAgentSession(sessions.find((item) => item.id === bound.id), scope)
    && projectAgentBinding(currentFactory().projects.find((item) => item.id === project.id) ?? project, scope)?.sessionId === bound.id;
  const liveRef = useRef(false);
  liveRef.current = live;
  const unread = useDiscussionUnread(live && bound ? JSON.stringify([key, bound.id]) : "", open, messages);

  const showError = (value: unknown) => setError(value instanceof ProjectAgentError ? tx[value.code] : tx.failure);
  const act = async (send: boolean, preset?: string, action?: ProjectQuickAction) => {
    if (send && project.writeRequest && project.writeRequest.status !== "failed") return;
    if (locked.current) return;
    if (!scope) { setError(accountId ? tx.workspace : tx.login); return; }
    if (!send) openingFor.current = key;
    locked.current = true; setBusy(true); setError(null);
    const current = guardFor(scope, epoch.current), submitted = preset ?? "";
    let writeId: string | undefined;
    try {
      // Bind before arming the request: failed session/account admission cannot consume a write.
      const openedId = await openProjectDiscussion(scope, current);
      if (!current()) return;
      if ((action === "write" || action === "speak") && writeInput) {
        const currentProject = currentFactory().projects.find(item => item.id === project.id);
        const currentScript = currentFactory().scripts.find(item => item.id === currentProject?.scriptId);
        if (!currentProject) throw new ProjectAgentError("stale");
        await stopFailedWriteForRetry(scope, current, openedId);
        const loaded = await loadProjectContext(currentProject, currentScript, latest.current.context, current);
        writeId = beginWriteRequest(project.id, { ...writeInput(), ...writingCheckPolicy(loaded) });
        patchProject(project.id, { startWriting: false, writingStartedAt: new Date().toISOString() });
        recordWorkStep(project.id, "script", "running", wtx.progress[0]);
      }
      if (action) pendingAction.current = { action, before: new Set(useAppStore.getState().messages.map(item => item.id)), topicSignature: JSON.stringify(workTopic(currentFactory().projects.find(item => item.id === project.id) ?? project)) };
      if (action === "topic") onTopicState?.("running");
      const id = send ? await sendProjectFeedback(scope, current, () => latest.current.context, submitted, action === "topic" ? (sessionId, userMessageId) => {
        if (current() && pendingAction.current?.action === "topic") pendingAction.current.replyTo = { sessionId, userMessageId };
      } : undefined) : openedId;
      if (!current()) return;
      setBound({ key, id }); setOpen(true);
    } catch (value) {
      if (current()) {
        if (action === "topic") { pendingAction.current = null; onTopicState?.("failed"); }
        showError(value);
        const latestProject = currentFactory().projects.find(item => item.id === project.id);
        if (send && writeId && latestProject?.writeRequest?.id === writeId) {
          patchProject(project.id, { writeRequest: { ...latestProject.writeRequest, status: "failed" } });
          recordWorkStep(project.id, "script", "failed", tx.admission);
        }
      }
    }
    finally { locked.current = false; if (mounted.current) setBusy(false); }
  };

  // Work entry is visible by default. Binding a validated local session never prompts.
  // Retry only on an explicit reopen or new owner; an error never loops admissions.
  useEffect(() => {
    if (!open) { openingFor.current = ""; suspended.current = false; return; }
    if (suspended.current) return;
    if (!scope) { openingFor.current = ""; return; }
    if (live) { openingFor.current = key; return; }
    if (busy || openingFor.current === key) return;
    openingFor.current = key;
    void act(false);
    // Admission captures the current owner, never a stale callback scope.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, key, live, busy]);
  const prepareWorkspace = async (current: () => boolean) => {
    setPreparing(true); setError(null);
    try { await prepareWorkWorkspace(current); }
    catch { if (current()) setError(tx.workspace); }
    finally { if (mounted.current) setPreparing(false); }
  };
  useEffect(() => {
    if (workspace || !accountId || useAppStore.getState().workspace?.remote) return;
    let alive = true;
    const id = project.id, owner = accountId;
    void prepareWorkspace(() => alive && latest.current.projectId === id && account.current === owner);
    return () => { alive = false; };
  }, [workspace, accountId, project.id, tx.workspace]);

  // Existing Composer owns sending/drafts/approvals. Gate its explicit sends at the
  // account boundary, then replay that same UI action (never another prompt runtime).
  const admitComposer = (event: MouseEvent<HTMLDivElement> | KeyboardEvent<HTMLDivElement>) => {
    if (replaying.current) return;
    if (!liveRef.current || !scope) { event.preventDefault(); event.stopPropagation(); return; }
    const target = event.target as HTMLElement;
    const keyboard = "key" in event;
    if (keyboard && (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)) return;
    const submit = keyboard ? event.key === "Enter" && !event.shiftKey
      && ((useAppStore.getState().settings?.enterToSend ?? true) || event.ctrlKey || event.metaKey || event.altKey)
      && target.closest('[contenteditable="true"]')
      : target.closest(".send-btn") && !target.closest(".stop-btn");
    if (!submit) return;
    event.preventDefault(); event.stopPropagation();
    if (checking.current) return;
    checking.current = true;
    const current = guardFor(scope, epoch.current), id = bound?.id;
    const draftAtClick = target.closest('.composer-shell')?.querySelector('.composer-input')?.textContent;
    const init = keyboard ? { key: event.key, code: event.code, ctrlKey: event.ctrlKey, metaKey: event.metaKey, shiftKey: event.shiftKey, altKey: event.altKey, bubbles: true, cancelable: true } : null;
    void validateProjectAgentAccount(scope, current).then(() => {
      if (!current() || !liveRef.current || useAppStore.getState().activeSessionId !== id || !target.isConnected
        || target.closest('.composer-shell')?.querySelector('.composer-input')?.textContent !== draftAtClick) throw new ProjectAgentError("stale");
      replaying.current = true;
      try { if (init) target.dispatchEvent(new globalThis.KeyboardEvent("keydown", init)); else target.closest<HTMLButtonElement>(".send-btn")?.click(); }
      finally { replaying.current = false; }
    }).catch((value) => { if (current()) { setBound(null); showError(value); } }).finally(() => { checking.current = false; });
  };

  // Shared Composer retains draft/admission/approval ownership; only context is scoped.
  const contextualPrompt = async (content: string) => {
    if (pendingAction.current?.action === "topic") onTopicState?.("idle");
    pendingAction.current = null;
    if (!scope || !liveRef.current || !bound) throw new ProjectAgentError("stale");
    const current = guardFor(scope, epoch.current), id = bound.id;
    revokeWriteTurn(project.id);
    await validateProjectAgentAccount(scope, current);
    const state = useAppStore.getState();
    const latestProject = currentFactory().projects.find(item => item.id === project.id);
    if (!current() || !liveRef.current || state.activeSessionId !== id || state.selectingSessionId || !latestProject) throw new ProjectAgentError("stale");
    const latestScript = currentFactory().scripts.find(item => item.id === latestProject.scriptId);
    const loaded = await loadProjectContext(latestProject, latestScript, latest.current.context, current);
    await validateProjectAgentAccount(scope, current);
    return { id, content: projectAgentPrompt({ ...latestProject, writeRequest: undefined }, latestScript, loaded, content) };
  };
  const sendFromComposer: AppState["sendPrompt"] = async (content, draft, target, accepted) => {
    try {
      const input = await contextualPrompt(content);
      if (target && target !== input.id) throw new ProjectAgentError("stale");
      return await useAppStore.getState().sendPrompt(input.content, draft, input.id, accepted);
    } catch (value) { if (mounted.current) showError(value); return false; }
  };
  const steerFromComposer: AppState["steerPrompt"] = async (content, draft) => {
    try {
      const input = await contextualPrompt(content);
      return await useAppStore.getState().steerPrompt(input.content, draft);
    } catch (value) { if (mounted.current) showError(value); return false; }
  };

  const candidates = live && activeId ? messages.flatMap((message) => {
    const revision = parseProjectAgentRevision(message, activeId, running);
    return revision ? [revision] : [];
  }) : [];
  const add = async (revision: ProjectAgentRevision) => {
    if (!scope || !live || !onRevision || locked.current) return;
    locked.current = true;
    const current = guardFor(scope, epoch.current);
    try {
      await validateProjectAgentAccount(scope, current);
      const state = useAppStore.getState();
      const message = state.messages.find((item) => item.id === revision.sourceMessageId);
      const checked = message && parseProjectAgentRevision(message, revision.sourceSessionId, state.runningSessions[revision.sourceSessionId] === true);
      if (!current() || !liveRef.current || state.activeSessionId !== revision.sourceSessionId || !checked) throw new ProjectAgentError("stale");
      importProjectAgentRevision(projectAgentRevisionKey(scope, checked), () => onRevision(checked));
      redraw((value) => value + 1);
    } catch (value) { if (current()) showError(value); }
    finally { locked.current = false; }
  };

  const publishCandidates = live && activeId ? messages.flatMap((message) => {
    const publish = parseProjectAgentPublish(message, activeId, running);
    return publish && !project.writeAdoptions?.some(receipt => receipt.sessionId === activeId && receipt.messageId === message.id) ? [publish] : [];
  }) : [];
  const savePublish = async (publish: ProjectAgentPublish) => {
    if (!scope || !live || locked.current) return;
    locked.current = true;
    const current = guardFor(scope, epoch.current);
    try {
      await validateProjectAgentAccount(scope, current);
      const state = useAppStore.getState();
      const message = state.messages.find((item) => item.id === publish.sourceMessageId);
      const checked = message && parseProjectAgentPublish(message, publish.sourceSessionId, state.runningSessions[publish.sourceSessionId] === true);
      if (!current() || !liveRef.current || state.activeSessionId !== publish.sourceSessionId || !checked) throw new ProjectAgentError("stale");
      importProjectAgentRevision(projectAgentPublishKey(scope, checked), () => patchProject(project.id, { publishCopy: { platforms: checked.platforms } }));
      redraw((value) => value + 1);
    } catch (value) { if (current()) showError(value); }
    finally { locked.current = false; }
  };
  const hasScript = Boolean(script?.body.trim());

  // The answer to this Work's pending write run is taken in without a click: a failed check
  // asks the same chat to fix only those problems once, the next answer is taken in as it is.
  const pendingWrite = project.writeRequest?.id;
  const writeAnswer = pendingWrite ? [...candidates].reverse().find((revision) => revision.requestId === pendingWrite
    && !project.writeRequest?.handledMessageIds?.includes(revision.sourceMessageId)
    && ownsWriteReply(project.writeRequest!, revision.sourceMessageId, revision.sourceSessionId, messages)) : undefined;
  useEffect(() => {
    if (!writeAnswer || !scope || !live || !onAdopt) return;
    const handledKey = JSON.stringify(["write", projectAgentRevisionKey(scope, writeAnswer)]);
    if (isProjectAgentRevisionImported(handledKey)) return;
    const latestProject = currentFactory().projects.find((item) => item.id === project.id);
    if (!latestProject?.writeRequest || latestProject.writeRequest.id !== writeAnswer.requestId) return;
    const message = useAppStore.getState().messages.find((item) => item.id === writeAnswer.sourceMessageId);
    const publish = message ? parseProjectAgentPublish(message, writeAnswer.sourceSessionId, false) : null;
    const decision = decideWriteResult(latestProject, writeAnswer, publish, zh, reference, useAppStore.getState().messages);
    if (decision.kind === "ignore") return;
    importProjectAgentRevision(handledKey, () => {
      if (decision.kind === "adopt") { if (consumeWriteTurn(project.id, writeAnswer.requestId!, writeAnswer)) onAdopt(writeAnswer, publish, decision.check); return; }
      patchProject(project.id, { writeRequest: { ...latestProject.writeRequest!, retried: true, handledMessageIds: [...(latestProject.writeRequest?.handledMessageIds ?? []), writeAnswer.sourceMessageId] } });
    });
    if (decision.kind === "retry") {
      const current = guardFor(scope, epoch.current);
      void sendProjectFeedback(scope, current, () => latest.current.context, decision.feedback).catch((value) => {
        if (current()) { showError(value); if (consumeWriteTurn(project.id, writeAnswer.requestId!, writeAnswer)) onAdopt(writeAnswer, publish, decision.check); }
      });
    }
    // Runs once per finished answer; everything else is read fresh above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [writeAnswer?.sourceMessageId, live, project.writeRequest?.replyTo?.userMessageId]);

  // A previous client may have rejected valid writing-only step metadata. Reuse that
  // complete owned answer locally instead of sending a second paid model request.
  useEffect(() => {
    if (!scope || !live || !onAdopt || running || busy) return;
    const result = findFailedFormatWriteResult(project, script, activeId ?? "", messages, running);
    if (!result) return;
    const current = guardFor(scope, epoch.current);
    void validateProjectAgentAccount(scope, current).then(() => {
      if (!current() || !liveRef.current) return;
      const state = useAppStore.getState(), latestProject = currentFactory().projects.find(item => item.id === project.id);
      const latestScript = currentFactory().scripts.find(item => item.id === latestProject?.scriptId);
      const checked = latestProject && findFailedFormatWriteResult(latestProject, latestScript, activeId ?? "", state.messages, state.runningSessions[activeId ?? ""] === true);
      if (!checked || checked.sourceMessageId !== result.sourceMessageId || !latestProject?.writeRequest) return;
      const request = latestProject.writeRequest;
      const message = state.messages.find(item => item.id === checked.sourceMessageId);
      const publish = message ? parseProjectAgentPublish(message, checked.sourceSessionId, false) : null;
      const decision = decideWriteResult({ writeRequest: { ...request, status: "running", retried: true } }, checked, publish, zh, reference, state.messages);
      if (decision.kind !== "adopt") return;
      importProjectAgentRevision(JSON.stringify(["recovered-write", projectAgentRevisionKey(scope, checked)]), () => {
        patchProject(project.id, { writeRequest: { ...request, status: "failed", consumed: true },
          writeAdoptions: [...(latestProject.writeAdoptions ?? []), { requestId: request.id, sessionId: checked.sourceSessionId, messageId: checked.sourceMessageId }].slice(-100) });
        onAdopt(checked, publish, decision.check);
      });
    }).catch(value => { if (current()) showError(value); });
    // Canonical messages and latest store are rechecked after account validation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, running, busy, messages, project.writeRequest?.status, script?.body]);

  // A deliberate entry-point marker is consumed once, not on ordinary opens/remounts.
  useEffect(() => {
    if (!scope || busy || locked.current) return;
    if (command && command.id !== commandSeen.current) {
      commandSeen.current = command.id;
      void act(true, quickActionRequest(command.action, zh), command.action);
      onCommandDone?.(command.id);
    } else if (shouldStartWorkWriting(project, script)) {
      patchProject(project.id, { startWriting: false, writingStartedAt: new Date().toISOString(), activeStage: "script" });
      void act(true, quickActionRequest("write", zh), "write");
    }
    // Only explicit command/account admission changes; ordinary renders must not send.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [command?.id, key, project.startWriting, script?.id, busy]);
  const tail = live ? messages.filter(item => item.role === "assistant" && !item.parentToolCallId).at(-1) : undefined;
  useEffect(() => {
    if (!tail || !project.writeRequest || !ownsWriteReply(project.writeRequest, tail.id, activeId ?? "", messages)) return;
    applyWriteProgress(project.id, tail.content);
    // Informational stream updates do not dispatch any action.
  }, [tail?.content, open, project.id, project.writeRequest?.replyTo?.userMessageId]);
  // Explicit packaging/angle buttons adopt their own next result; ordinary chat stays a suggestion.
  useEffect(() => {
    const pending = pendingAction.current;
    if (!pending || !live || running || busy) return;
    const fresh = messages.filter(item => !pending.before.has(item.id));
    if (pending.action === "topic") {
      const binding = pending.replyTo;
      if (!binding || binding.sessionId !== activeId) return;
      const owned = fresh.filter(item => {
        const index = messages.findIndex(message => message.id === item.id);
        const user = messages.slice(0, index).findLast(message => message.role === "user" && !message.parentToolCallId);
        return user?.id === binding.userMessageId && !user.sessionMessage;
      });
      const options = owned.map(item => parseWorkTopicCandidates(item, false)).find(Boolean);
      if (options) {
        const saved = saveWorkTopicCandidates(project.id, options, pending.topicSignature);
        pendingAction.current = null; onTopicState?.(saved ? "idle" : "failed");
      } else if (owned.some(item => item.role === "assistant" && item.status === "complete" && !item.parentToolCallId)) {
        pendingAction.current = null; onTopicState?.("failed");
      }
      return;
    }
    if (pending.action === "publish") {
      const value = fresh.map(item => parseProjectAgentPublish(item, activeId ?? "", false)).find(Boolean);
      if (value) {
        const check = checkScript({ script: "", titles: value.platforms.flatMap(item => item.titles), covers: value.platforms.flatMap(item => item.covers) });
        if (!check.ok && !pending.retried && scope) {
          pendingAction.current = { ...pending, retried: true, before: new Set(messages.map(item => item.id)) };
          const current = guardFor(scope, epoch.current);
          const feedback = [zh ? "检查没过，只改这些包装项并返回 nexcut-publish：" : "Check failed. Fix only these packaging fields and return nexcut-publish:", ...check.issues.map(issue => describeScriptIssue(issue, zh))].join("\n");
          void sendProjectFeedback(scope, current, () => latest.current.context, feedback).catch(value => { if (current()) showError(value); });
          return;
        }
        patchProject(project.id, { publishCopy: { platforms: value.platforms }, scriptCheck: { ok: check.ok, issues: check.issues, at: new Date().toISOString() } });
        pendingAction.current = null;
      }
    }
    if (pending.action === "angle") {
      const value = fresh.map(item => parseProjectAgentTopic(item, false)).find(Boolean);
      if (value) {
        if (applyWorkTopicProposal(project.id, value, pending.topicSignature)) recordWorkStep(project.id, "topic", "done", value.summary);
        pendingAction.current = null;
      }
    }
  }, [messages, running, busy, live, activeId, project.id, onTopicState]);
  const outputClock = useRef({ requestId: "", signature: "", at: 0 });
  useEffect(() => {
    if (!live || !scope || !project.writeRequest || busy) return;
    const requestId = project.writeRequest.id, ownedSession = activeId;
    const before = new Set(project.writeRequest.beforeMessageIds ?? []);
    const output = messages.filter(item => item.role === "assistant" && !item.parentToolCallId && !before.has(item.id)
      && ownsWriteReply(project.writeRequest!, item.id, activeId ?? "", messages));
    const signature = JSON.stringify(output.map(item => [item.id, item.content, item.thinking, item.status]));
    const clock = outputClock.current;
    if (clock.requestId !== requestId) { clock.requestId = requestId; clock.signature = signature; clock.at = Math.max(Date.parse(project.writeRequest.lastOutputAt ?? project.writeRequest.requestedAt), ...output.map(item => Date.parse(item.createdAt)).filter(value => Number.isFinite(value) && value <= Date.now())); }
    else if (clock.signature !== signature) { clock.signature = signature; clock.at = Date.now(); }
    const currentScope = guardFor(scope, epoch.current);
    const evaluate = () => {
      if (!currentScope() || !liveRef.current || useAppStore.getState().activeSessionId !== ownedSession) return;
      const current = currentFactory().projects.find(item => item.id === project.id), state = useAppStore.getState();
      if (!current?.writeRequest || current.writeRequest.id !== requestId) return;
      const decision = decideWriteRecovery(current.writeRequest, state.messages, !!ownedSession && state.runningSessions[ownedSession] === true, Date.now(), clock.at);
      if (decision.kind === "none") return;
      const fail = () => {
        const latestProject = currentFactory().projects.find(item => item.id === project.id);
        if (!currentScope() || latestProject?.writeRequest?.id !== requestId) return;
        patchProject(project.id, { writeRequest: { ...latestProject.writeRequest, status: "failed", question: undefined } });
        recordWorkStep(project.id, "script", "failed", tx.failure);
      };
      if (decision.kind === "fail") { fail(); return; }
      clock.at = Date.now();
      patchProject(project.id, { writeRequest: { ...current.writeRequest, formatRetried: true, formatHandledMessageIds: decision.messageIds, lastOutputAt: new Date(clock.at).toISOString(), status: "running" } });
      void sendProjectFeedback(scope, currentScope, () => latest.current.context, writeFormatFeedback(requestId, zh)).catch(value => { if (currentScope()) { showError(value); fail(); } });
    };
    evaluate();
    const timer = setTimeout(evaluate, Math.max(1, WRITE_INACTIVITY_MS - (Date.now() - clock.at)));
    return () => clearTimeout(timer);
    // Clock/protocol state is read from the current owned store; no implicit paid tools.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, running, messages, project.writeRequest?.id, project.writeRequest?.status, busy]);
  const suggestionCandidates = candidates.filter(item => {
    if (!item.requestId) return true;
    if (project.writeAdoptions?.some(receipt => receipt.sessionId === item.sourceSessionId && receipt.messageId === item.sourceMessageId)) return false;
    const handledKey = scope && JSON.stringify(["write", projectAgentRevisionKey(scope, item)]);
    return !handledKey || !isProjectAgentRevisionImported(handledKey);
  });
  const resize = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = event.clientX, initial = width, target = event.currentTarget;
    target.setPointerCapture(event.pointerId);
    const move = (e: PointerEvent) => setWidth(dockWidth(initial + start - e.clientX));
    const done = () => { target.removeEventListener("pointermove", move); target.removeEventListener("pointerup", done); target.removeEventListener("pointercancel", done); };
    target.addEventListener("pointermove", move); target.addEventListener("pointerup", done); target.addEventListener("pointercancel", done);
  };
  return <div className={`cf-project-agent ${open ? "is-open" : "is-collapsed"}`} data-project-agent={project.id}
    style={{ "--work-chat-width": `${width}px` } as CSSProperties}>
    {open ? <>
      <div className="work-chat-resize" role="separator" aria-orientation="vertical" aria-label={tx.title} tabIndex={0}
        aria-valuemin={300} aria-valuemax={720} aria-valuenow={width} onPointerDown={resize}
        onKeyDown={event => { if (event.key === "ArrowLeft" || event.key === "ArrowRight") { event.preventDefault(); setWidth(dockWidth(width + (event.key === "ArrowLeft" ? 24 : -24))); } }} />
      <aside id={`${titleId}-panel`} className="cf-project-agent-panel cf-work-discussion" aria-label={tx.title} tabIndex={-1} ref={panel}>
        {project.calendarEntryId ? <CalendarWorkRunCard key={`${key}:${project.calendarEntryId}`} project={project} /> : null}
        {error && <p className="cf-project-agent-notice" role="alert">{error}</p>}
        {live && runtimeError && <p className="cf-project-agent-notice" role="alert">{runtimeError}</p>}
        {project.writeRequest ? <div className="work-run-card" role="status"><ol>{wtx.progress.map((label, index) => <li key={label} data-active={index + 1 === (project.writeRequest?.progress ?? 1)}>{index + 1}. {label}</li>)}</ol>
          {project.writeRequest.question ? <p>{project.writeRequest.question}</p> : null}
          {project.writeRequest.status === "failed" ? <Button size="sm" onClick={() => void act(true, quickActionRequest("write", zh), "write")}>{wtx.retry}</Button> : null}</div> : null}
        {live && bound ? <>
          {onRevision && suggestionCandidates.length > 0 && <div className="cf-project-agent-candidates" aria-label={tx.candidates}>
            {suggestionCandidates.map(revision => {
              const imported = !!scope && isProjectAgentRevisionImported(projectAgentRevisionKey(scope, revision));
              return <div key={revision.sourceMessageId}><span>{revision.title}</span><Button size="sm" disabled={imported} onClick={() => void add(revision)}>{imported ? tx.added : tx.add}</Button></div>;
            })}
          </div>}
          {publishCandidates.length > 0 && <div className="cf-project-agent-candidates" aria-label={tx.publishCandidates}>
            {publishCandidates.map(publish => {
              const saved = !!scope && isProjectAgentRevisionImported(projectAgentPublishKey(scope, publish));
              return <div key={`publish-${publish.sourceMessageId}`}><span>{tx.publishTitle}</span><Button size="sm" data-action="save-publish-copy" disabled={saved} onClick={() => void savePublish(publish)}>{saved ? tx.savedPublish : tx.savePublish}</Button></div>;
            })}
          </div>}
          {script?.styleName && scope && !running ? <WorkStyleSuggestions key={`${scope.accountId}:${project.id}:${script.styleName}`} name={script.styleName} projectId={project.id} accountId={scope.accountId} messages={messages} /> : null}
          {scope && onPaidAction ? <WorkPaidActionCards key={`${key}:${bound.id}`} scope={scope} sessionId={bound.id} project={project} script={script} onReview={onPaidAction} /> : null}
          <div className="cf-project-agent-chat" onClickCapture={admitComposer} onKeyDownCapture={admitComposer}>
            <SessionPane sessionId={bound.id} visible />
            {projectStageQuickActions(stage).length > 0 && <div className="cf-project-agent-quick cf-work-discussion-quick" role="group" aria-label={tx.quickLabel}>
              {projectStageQuickActions(stage).map(action => {
                const Icon = { topic: IconTextSelect, angle: IconRefresh, speak: IconMic, review: IconListChecks, publish: IconTextSelect }[action];
                return <Button key={action} size="sm" data-action={`project-quick-${action}`} disabled={busy || running || (needsScriptBody(action) && !hasScript)} onClick={() => void act(true, quickActionRequest(action, zh), action)}><Icon size={14} aria-hidden />{stage === "cover" ? wtx.coverText : tx.quick[action]}</Button>;
              })}
            </div>}
            <Composer key={bound.id} onSendPrompt={sendFromComposer} onSteerPrompt={steerFromComposer} />
          </div>
        </> : <div className="cf-project-agent-suspended"><p>{busy || preparing ? tx.busy : !accountId ? tx.login : !workspace ? tx.workspace : tx.waiting}</p><Button onClick={() => {
          suspended.current = false;
          if (!workspace && accountId) { const owner = accountId, id = project.id; void prepareWorkspace(() => mounted.current && account.current === owner && latest.current.projectId === id); }
          else void act(false);
        }} disabled={busy || preparing || !accountId}>{wtx.retry}</Button></div>}
      </aside>
    </> : <div className="cf-discussion-rail">
      <Button variant="ghost" data-action="open-work-discussion" aria-expanded={false}
        aria-controls={`${titleId}-panel`} aria-label={unread ? `${tx.reopen} · ${tx.unread}` : tx.reopen}
        title={unread ? `${tx.reopen} · ${tx.unread}` : tx.reopen}
        onClick={() => { if (mounted.current) setOpen(true); }}>
        <IconChat size={18} aria-hidden />
        {unread ? <span className="cf-discussion-unread" data-discussion-unread role="status" aria-label={tx.unread} /> : null}
      </Button>
    </div>}
  </div>;
}
/** Saved per-platform publishing text: collapsed by default, each line copyable. */
export function PublishCopyView({ value, tx, projectId }: { value: PublishCopy; tx?: (typeof copy)["zh"]; projectId?: string }) {
  const { i18n } = useTranslation();
  tx = tx ?? copy[i18n.language.startsWith("zh") ? "zh" : "en"];
  const [copied, setCopied] = useState<string | null>(null);
  const [pickError, setPickError] = useState(""), [picking, setPicking] = useState(false), [picked, setPicked] = useState("");
  const choose = async (platform: string, field: "titles" | "openings", text: string) => {
    if (!projectId || picking) return; setPicking(true); setPickError("");
    try { await selectPackaging(projectId, platform, field, text); setPicked(`${platform}:${field}:${text}`); }
    catch (value) { setPickError(value instanceof Error ? value.message : String(value)); }
    finally { setPicking(false); }
  };
  const copyText = (text: string) => {
    void navigator.clipboard?.writeText(text).then(() => setCopied(text)).catch(() => {});
  };
  const groups: Array<["titles" | "covers" | "openings", string]> = [["titles", tx.titles], ["covers", tx.covers], ["openings", tx.openings]];
  return <details className="cf-publish-copy" data-publish-copy>
    <summary>{tx.publishTitle} · {value.platforms.map((item) => item.platform).join(" / ")}</summary>
    {pickError && <p role="alert">{pickError}</p>}
    {value.platforms.map((platform) => <section key={platform.platform}>
      <strong>{platform.platform}</strong>
      {groups.map(([field, label]) => platform[field].length ? <div key={field} className="cf-publish-copy-group">
        <span>{label}</span>
        <ul>{platform[field].map((text, index) => <li key={`${field}-${index}`}>
          <p>{text}</p>
          {projectId && field !== "covers" && <Button size="sm" disabled={picking} data-action="select-packaging" onClick={() => void choose(platform.platform, field, text)}>{picked === `${platform.platform}:${field}:${text}` ? (i18n.language.startsWith("zh") ? "已选择 · 待确认偏好" : "Selected · preference pending") : (i18n.language.startsWith("zh") ? "选择并记录信号" : "Select & record signal")}</Button>}
          <Button size="sm" variant="ghost" data-action="copy-publish-text" onClick={() => copyText(text)}>{copied === text ? tx.copied : tx.copy}</Button>
        </li>)}</ul>
      </div> : null)}
    </section>)}
  </details>;
}
