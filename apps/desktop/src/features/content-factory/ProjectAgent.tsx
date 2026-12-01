import { useEffect, useId, useLayoutEffect, useRef, useState, type MouseEvent, type KeyboardEvent } from "react";
import { flushSync, createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Composer } from "../../components/Composer";
import { SessionPane } from "../../components/SessionPane";
import { Button } from "../../components/ui";
import { api } from "../../lib/api";
import { normalizeProjectPath } from "../../lib/sidebar-session-groups";
import { useAppStore, type AppState } from "../../stores/app-store";
import { ACCOUNT_EVENT } from "../autoedit/AutoeditAccount";
import { currentFactory, patchProject, type ContentProject, type PublishCopy, type ScriptDraft } from "./store";
import type { ScriptVersion } from "./cloud";
import type { ScriptCheckResult } from "./scriptCheck";
import {
  importProjectAgentRevision, isProjectAgentRevisionImported, isProjectAgentSession,
  openProjectDiscussion, parseProjectAgentPublish, parseProjectAgentRevision, projectAgentBinding, ProjectAgentError,
  projectAgentPublishKey, projectAgentRevisionKey, projectAgentScopeKey, projectAgentPrompt, PROJECT_QUICK_ACTIONS,
  quickActionRequest, sendProjectFeedback, validateProjectAgentAccount, beginWriteRequest, decideWriteResult, needsScriptBody,
  type ProjectAgentPublish, type ProjectAgentScope, type ProjectAgentRevision, type ProjectQuickAction,
} from "./projectAgent.ts";
import { setWorkDiscussionAvailable, setWorkDiscussionOpen, useWorkDiscussion } from "./workDiscussion";
import "./project-agent.css";

const copy = {
  en: {
    feedback: "Feedback on this draft", placeholder: "What should change? Or ask for diagnosis only…", send: "Send feedback", open: "AI discussion", reopen: "Open discussion",
    title: "Work discussion", close: "Close discussion", hint: "Optional · uses your normal Agent model and approvals; model usage may be charged. Opening sends nothing.",
    shared: "Your discussion keeps its draft and selected model when closed.",
    waiting: "Discussion suspended. Reopen to validate this work and account.", add: "Add revision to options", added: "Added to options", candidates: "Revised options — not applied",
    login: "Sign in to NexCut before opening this work's discussion.", workspace: "The creation space is unavailable. Go back and retry.",
    stale: "Discussion paused. Reopen to continue.", unavailable: "This discussion is unavailable. Try again.",
    admission: "Feedback was not accepted. Your text is kept; check the Agent model, pending approvals or error and retry.", failure: "Unable to open/send. Your feedback is kept. Try again.", busy: "Working…",
    quick: { write: "Write script", speak: "Speak naturally", review: "Review", publish: "Titles & opening" }, quickLabel: "Quick polish",
    savePublish: "Save to Work", savedPublish: "Saved", publishCandidates: "Publishing text — not saved",
    publishTitle: "Publishing text", titles: "Titles", covers: "Cover text", openings: "Openings", copy: "Copy", copied: "Copied",
  },
  zh: {
    feedback: "对当前文案的反馈", placeholder: "哪里需要调整？也可以只要求诊断…", send: "发送反馈", open: "AI 讨论", reopen: "打开讨论",
    title: "作品讨论", close: "关闭讨论", hint: "可选 · 使用正常 Agent 模型和审批，模型调用可能产生费用。仅打开不会发送。",
    shared: "关闭后保留讨论草稿和所选模型。",
    waiting: "讨论已暂停，请重新打开以校验作品与账号。", add: "添加到文案选项", added: "已添加到选项", candidates: "修改建议 — 尚未应用",
    login: "请先登录 NexCut，再打开此作品的讨论。", workspace: "创作空间暂不可用，请返回后重试。",
    stale: "讨论已暂停，请重新打开。", unavailable: "此讨论暂不可用，请重试。",
    admission: "反馈未被接受，已保留输入。请检查 Agent 模型、待审批事项或错误后重试。", failure: "打开或发送失败，反馈已保留，请重试。", busy: "处理中…",
    quick: { write: "写文案", speak: "说人话", review: "体检", publish: "标题和开头" }, quickLabel: "一键精修",
    savePublish: "保存到作品", savedPublish: "已保存", publishCandidates: "发布文字 — 尚未保存",
    publishTitle: "发布文字", titles: "标题", covers: "封面文字", openings: "开头", copy: "复制", copied: "已复制",
  },
};

export interface ProjectAgentProps {
  project: ContentProject;
  /** Current reference draft; sending resolves the latest persisted project/script again. */
  script?: ScriptDraft;
  /** Parent-built current titles/style/materials context. It is untrusted reference data. */
  context: string;
  /** Append a candidate only. Never replace the selected script from this callback. */
  onRevision?: (version: ScriptVersion) => void;
  /** Settings for a write run started by the 写文案 button. */
  writeInput?: () => { durationSeconds: number; charsPerSecond?: number; platforms?: string[]; styleName?: string; requirement?: string };
  /** Take in the answer to this Work's pending write run (select it and keep its notes). */
  onAdopt?: (revision: ProjectAgentRevision, publish: ProjectAgentPublish | null, check: ScriptCheckResult) => void;
  /** Transcript of the Work's reference video, for the copy check. */
  reference?: string;
}

export function ProjectAgent({ project, script, context, onRevision, writeInput, onAdopt, reference }: ProjectAgentProps) {
  const { i18n } = useTranslation();
  const zh = i18n.language.startsWith("zh");
  const tx = copy[zh ? "zh" : "en"];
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
  const [error, setError] = useState<string | null>(null);
  const [, redraw] = useState(0);
  const mounted = useRef(false), epoch = useRef(0), locked = useRef(false), account = useRef<string | null>(null);
  const latest = useRef({ projectId: project.id, workspace, context });
  latest.current = { projectId: project.id, workspace, context };
  const panel = useRef<HTMLElement>(null), opener = useRef<HTMLButtonElement>(null);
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
    setBound(null); setOpen(false); setError(null);
  }, [project.id, workspace, accountId]);
  // The shell's panel button may open this Work's discussion only while the Work page is shown.
  useEffect(() => {
    setWorkDiscussionAvailable(true);
    return () => setWorkDiscussionAvailable(false);
  }, []);
  useLayoutEffect(() => {
    if (bound && activeId !== bound.id) { epoch.current++; setBound(null); }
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

  const showError = (value: unknown) => setError(value instanceof ProjectAgentError ? tx[value.code] : tx.failure);
  const act = async (send: boolean, preset?: string, action?: ProjectQuickAction) => {
    if (locked.current) return;
    if (!scope) { setError(accountId ? tx.workspace : tx.login); return; }
    locked.current = true; setBusy(true); setError(null);
    const current = guardFor(scope, epoch.current), submitted = preset ?? "";
    try {
      if (action === "write" && writeInput) beginWriteRequest(project.id, writeInput());
      const id = send ? await sendProjectFeedback(scope, current, () => latest.current.context, submitted)
        : await openProjectDiscussion(scope, current);
      if (!current()) return;
      setBound({ key, id }); setOpen(true);
    } catch (value) { if (current()) showError(value); }
    finally { locked.current = false; if (mounted.current) setBusy(false); }
  };
  const close = () => { epoch.current++; setOpen(false); setBound(null); opener.current?.focus(); };

  // Non-modal side panel: opening it (shell button, quick action or the card link) binds this
  // Work's discussion once; closing suspends it as before. Drafts stay in the shared Composer.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open && !wasOpen.current) {
      wasOpen.current = true;
      panel.current?.focus();
      if (!liveRef.current) void act(false);
    } else if (!open && wasOpen.current) {
      wasOpen.current = false;
      epoch.current++; setBound(null);
    }
    // act/live are read through refs; only the open transition matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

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
    if (!scope || !liveRef.current || !bound) throw new ProjectAgentError("stale");
    const current = guardFor(scope, epoch.current), id = bound.id;
    await validateProjectAgentAccount(scope, current);
    const state = useAppStore.getState();
    const latestProject = currentFactory().projects.find(item => item.id === project.id);
    if (!current() || !liveRef.current || state.activeSessionId !== id || state.selectingSessionId || !latestProject) throw new ProjectAgentError("stale");
    const latestScript = currentFactory().scripts.find(item => item.id === latestProject.scriptId);
    return { id, content: projectAgentPrompt(latestProject, latestScript, latest.current.context, content) };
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
    return publish ? [publish] : [];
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
  const writeAnswer = pendingWrite ? candidates.find((revision) => revision.requestId === pendingWrite) : undefined;
  useEffect(() => {
    if (!writeAnswer || !scope || !live || !onAdopt) return;
    const handledKey = JSON.stringify(["write", projectAgentRevisionKey(scope, writeAnswer)]);
    if (isProjectAgentRevisionImported(handledKey)) return;
    const latestProject = currentFactory().projects.find((item) => item.id === project.id);
    if (!latestProject?.writeRequest || latestProject.writeRequest.id !== writeAnswer.requestId) return;
    const message = useAppStore.getState().messages.find((item) => item.id === writeAnswer.sourceMessageId);
    const publish = message ? parseProjectAgentPublish(message, writeAnswer.sourceSessionId, false) : null;
    const decision = decideWriteResult(latestProject, writeAnswer, publish, zh, reference);
    if (decision.kind === "ignore") return;
    importProjectAgentRevision(handledKey, () => {
      if (decision.kind === "adopt") { onAdopt(writeAnswer, publish, decision.check); return; }
      patchProject(project.id, { writeRequest: { ...latestProject.writeRequest!, retried: true } });
    });
    if (decision.kind === "retry") {
      const current = guardFor(scope, epoch.current);
      void sendProjectFeedback(scope, current, () => latest.current.context, decision.feedback).catch((value) => { if (current()) showError(value); });
    }
    // Runs once per finished answer; everything else is read fresh above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [writeAnswer?.sourceMessageId, live]);

  return <div className="cf-project-agent" data-project-agent={project.id}>
    <div className="cf-project-agent-quick" role="group" aria-label={tx.quickLabel}>
      {PROJECT_QUICK_ACTIONS.filter((action) => action !== "write" || writeInput).map((action) => <Button key={action} size="sm" data-action={`project-quick-${action}`}
        disabled={busy || (needsScriptBody(action) && !hasScript)} onClick={() => void act(true, quickActionRequest(action, zh), action)}>{tx.quick[action]}</Button>)}
      <Button size="sm" variant="ghost" ref={opener} data-action="open-work-discussion" aria-pressed={open} disabled={busy}
        onClick={() => { if (open) close(); else void act(false); }}>{tx.open}</Button>
    </div>
    {error && <p role="alert">{error}</p>}
    {project.publishCopy?.platforms.length ? <PublishCopyView value={project.publishCopy} tx={tx} /> : null}
    {open && createPortal(<aside className="cf-project-agent-panel cf-work-discussion" aria-labelledby={titleId} tabIndex={-1} ref={panel}
      onKeyDown={(event) => { if (event.key === "Escape" && !event.defaultPrevented) { event.preventDefault(); close(); } }}>
      <header><h2 id={titleId}>{tx.title}</h2><Button size="sm" variant="ghost" onClick={close}>{tx.close}</Button></header>
      <div className="cf-project-agent-quick cf-work-discussion-quick" role="group" aria-label={tx.quickLabel}>
        {PROJECT_QUICK_ACTIONS.filter((action) => action !== "write" || writeInput).map((action) => <Button key={action} size="sm" data-action={`panel-quick-${action}`}
          disabled={busy || (needsScriptBody(action) && !hasScript)} onClick={() => void act(true, quickActionRequest(action, zh), action)}>{tx.quick[action]}</Button>)}
      </div>
      {error && <p className="cf-project-agent-notice" role="alert">{error}</p>}
      {live && runtimeError && <p className="cf-project-agent-notice" role="alert">{runtimeError}</p>}
      {live && bound ? <>
        {onRevision && candidates.length > 0 && <div className="cf-project-agent-candidates" aria-label={tx.candidates}>
          {candidates.map((revision) => {
            const imported = !!scope && isProjectAgentRevisionImported(projectAgentRevisionKey(scope, revision));
            return <div key={revision.sourceMessageId}><span>{revision.title}</span><Button size="sm" disabled={imported} onClick={() => void add(revision)}>{imported ? tx.added : tx.add}</Button></div>;
          })}
        </div>}
        {publishCandidates.length > 0 && <div className="cf-project-agent-candidates" aria-label={tx.publishCandidates}>
          {publishCandidates.map((publish) => {
            const saved = !!scope && isProjectAgentRevisionImported(projectAgentPublishKey(scope, publish));
            return <div key={`publish-${publish.sourceMessageId}`}><span>{tx.publishTitle} · {publish.platforms.map((item) => item.platform).join(" / ")}</span>
              <Button size="sm" data-action="save-publish-copy" disabled={saved} onClick={() => void savePublish(publish)}>{saved ? tx.savedPublish : tx.savePublish}</Button></div>;
          })}
        </div>}
        <div className="cf-project-agent-chat" onClickCapture={admitComposer} onKeyDownCapture={admitComposer}>
          <SessionPane sessionId={bound.id} visible />
          <Composer key={bound.id} onSendPrompt={sendFromComposer} onSteerPrompt={steerFromComposer} />
        </div>
      </> : <div className="cf-project-agent-suspended"><p>{busy ? tx.busy : tx.waiting}</p><Button onClick={() => void act(false)} disabled={busy}>{tx.reopen}</Button></div>}
    </aside>, document.body)}
  </div>;
}

/** Saved per-platform publishing text: collapsed by default, each line copyable. */
function PublishCopyView({ value, tx }: { value: PublishCopy; tx: (typeof copy)["zh"] }) {
  const [copied, setCopied] = useState<string | null>(null);
  const copyText = (text: string) => {
    void navigator.clipboard?.writeText(text).then(() => setCopied(text)).catch(() => {});
  };
  const groups: Array<["titles" | "covers" | "openings", string]> = [["titles", tx.titles], ["covers", tx.covers], ["openings", tx.openings]];
  return <details className="cf-publish-copy" data-publish-copy>
    <summary>{tx.publishTitle} · {value.platforms.map((item) => item.platform).join(" / ")}</summary>
    {value.platforms.map((platform) => <section key={platform.platform}>
      <strong>{platform.platform}</strong>
      {groups.map(([field, label]) => platform[field].length ? <div key={field} className="cf-publish-copy-group">
        <span>{label}</span>
        <ul>{platform[field].map((text, index) => <li key={`${field}-${index}`}>
          <p>{text}</p>
          <Button size="sm" variant="ghost" data-action="copy-publish-text" onClick={() => copyText(text)}>{copied === text ? tx.copied : tx.copy}</Button>
        </li>)}</ul>
      </div> : null)}
    </section>)}
  </details>;
}
