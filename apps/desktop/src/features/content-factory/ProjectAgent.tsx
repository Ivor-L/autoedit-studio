import { useEffect, useId, useLayoutEffect, useRef, useState, type MouseEvent, type KeyboardEvent } from "react";
import { flushSync, createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Composer } from "../../components/Composer";
import { SessionPane } from "../../components/SessionPane";
import { Button, Textarea } from "../../components/ui";
import { api } from "../../lib/api";
import { normalizeProjectPath } from "../../lib/sidebar-session-groups";
import { useAppStore, type AppState } from "../../stores/app-store";
import { ACCOUNT_EVENT } from "../autoedit/AutoeditAccount";
import { currentFactory, type ContentProject, type ScriptDraft } from "./store";
import type { ScriptVersion } from "./cloud";
import {
  importProjectAgentRevision, isProjectAgentRevisionImported, isProjectAgentSession,
  openProjectDiscussion, parseProjectAgentRevision, projectAgentBinding, ProjectAgentError,
  projectAgentRevisionKey, projectAgentScopeKey, projectAgentPrompt, sendProjectFeedback, validateProjectAgentAccount,
  type ProjectAgentScope, type ProjectAgentRevision,
} from "./projectAgent.ts";
import "./project-agent.css";

const copy = {
  en: {
    feedback: "Feedback on this draft", placeholder: "What should change? Or ask for diagnosis only…", send: "Send feedback", open: "Open discussion",
    title: "Project discussion", close: "Close discussion", hint: "Optional · uses your normal Agent model and approvals; model usage may be charged. Opening sends nothing.",
    shared: "This is the real active Agent session. Closing keeps its draft and model settings; switching sessions suspends this drawer.",
    waiting: "Discussion suspended. Reopen to validate this project and account.", add: "Add revision to options", added: "Added to options", candidates: "Revised options — not applied",
    login: "Sign in to NexCut before opening this project's discussion.", workspace: "Open a local desktop workspace first.",
    stale: "The account, workspace, project or active session changed. Reopen the discussion.", unavailable: "The linked session is unavailable or not an ordinary local session in this workspace.",
    admission: "Feedback was not accepted. Your text is kept; check the Agent model, pending approvals or error and retry.", failure: "Unable to open/send. Your feedback is kept. Try again.", busy: "Working…",
  },
  zh: {
    feedback: "对当前文案的反馈", placeholder: "哪里需要调整？也可以只要求诊断…", send: "发送反馈", open: "打开讨论",
    title: "项目讨论", close: "关闭讨论", hint: "可选 · 使用正常 Agent 模型和审批，模型调用可能产生费用。仅打开不会发送。",
    shared: "这里使用真正的当前 Agent 会话。关闭保留草稿和模型设置；切换会话将暂停此讨论。",
    waiting: "讨论已暂停，请重新打开以校验项目与账号。", add: "添加到文案选项", added: "已添加到选项", candidates: "修改建议 — 尚未应用",
    login: "请先登录 NexCut，再打开此项目的讨论。", workspace: "请先打开本地桌面工作区。",
    stale: "账号、工作区、项目或当前会话已变化，请重新打开讨论。", unavailable: "关联会话不可用，或不是此工作区内的普通本地会话。",
    admission: "反馈未被接受，已保留输入。请检查 Agent 模型、待审批事项或错误后重试。", failure: "打开或发送失败，反馈已保留，请重试。", busy: "处理中…",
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
}

export function ProjectAgent({ project, context, onRevision }: ProjectAgentProps) {
  const { i18n } = useTranslation();
  const tx = copy[i18n.language.startsWith("zh") ? "zh" : "en"];
  const workspace = useAppStore((state) => state.workspace?.remote ? null : normalizeProjectPath(state.workspace?.path));
  const runtimeError = useAppStore((state) => state.error);
  const activeId = useAppStore((state) => state.activeSessionId);
  const selectingId = useAppStore((state) => state.selectingSessionId);
  const messages = useAppStore((state) => state.messages);
  const running = useAppStore((state) => activeId ? state.runningSessions[activeId] === true : false);
  const sessions = useAppStore((state) => state.sessions);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [open, setOpen] = useState(false);
  const [bound, setBound] = useState<{ key: string; id: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, redraw] = useState(0);
  const mounted = useRef(false), epoch = useRef(0), locked = useRef(false), account = useRef<string | null>(null);
  const feedbackOwner = useRef<string | null>(null);
  const latest = useRef({ projectId: project.id, workspace, context });
  latest.current = { projectId: project.id, workspace, context };
  const panel = useRef<HTMLElement>(null), opener = useRef<HTMLButtonElement>(null);
  const replaying = useRef(false), checking = useRef(false);
  const titleId = useId(), feedbackId = useId();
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
        if (!account.current) { feedbackOwner.current = null; setFeedback(""); }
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
  useLayoutEffect(() => { setFeedback(""); }, [project.id, workspace]);
  useLayoutEffect(() => {
    if (!accountId) return;
    if (feedbackOwner.current && feedbackOwner.current !== accountId) setFeedback("");
    feedbackOwner.current = accountId;
  }, [accountId]);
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
  const act = async (send: boolean) => {
    if (locked.current) return;
    if (!scope) { setError(accountId ? tx.workspace : tx.login); return; }
    locked.current = true; setBusy(true); setError(null);
    const current = guardFor(scope, epoch.current), submitted = feedback;
    try {
      const id = send ? await sendProjectFeedback(scope, current, () => latest.current.context, submitted)
        : await openProjectDiscussion(scope, current);
      if (!current()) return;
      setBound({ key, id }); setOpen(true);
      if (send) setFeedback((value) => value === submitted ? "" : value);
    } catch (value) { if (current()) showError(value); }
    finally { locked.current = false; if (mounted.current) setBusy(false); }
  };
  const close = () => { epoch.current++; setOpen(false); setBound(null); opener.current?.focus(); };

  // Modal focus stays in the portal; closing never clears/adopts a Composer draft.
  useEffect(() => {
    if (!open) return;
    const prior = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panel.current?.focus();
    const keyboard = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); close(); return; }
      if (event.key !== "Tab") return;
      const nodes = panel.current?.querySelectorAll<HTMLElement>('button:not(:disabled), textarea:not(:disabled), [contenteditable="true"], [tabindex="0"]');
      const visible = [...(nodes ?? [])].filter((node) => node.getClientRects().length);
      const first = visible[0], last = visible.at(-1);
      if (!first) { event.preventDefault(); panel.current?.focus(); }
      else if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", keyboard);
    return () => { document.removeEventListener("keydown", keyboard); if (prior?.isConnected) prior.focus(); };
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

  return <div className="cf-project-agent" data-project-agent={project.id}>
    <label htmlFor={feedbackId}>{tx.feedback}</label>
    <Textarea id={feedbackId} rows={2} value={feedback} maxLength={12000} placeholder={tx.placeholder}
      onChange={(event) => setFeedback(event.target.value)} disabled={busy} />
    <div className="cf-project-agent-actions">
      <Button size="sm" variant="primary" disabled={busy || !feedback.trim()} onClick={() => void act(true)}>{busy ? tx.busy : tx.send}</Button>
      <Button size="sm" ref={opener} disabled={busy} onClick={() => void act(false)}>{tx.open}</Button>
    </div>
    <small>{tx.hint}</small>
    {error && <p role="alert">{error}</p>}
    {open && createPortal(<div className="cf-project-agent-overlay">
      <div className="cf-project-agent-backdrop" onClick={close} />
      <section className="cf-project-agent-panel" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} ref={panel}>
        <header><h2 id={titleId}>{tx.title}</h2><Button size="sm" onClick={close}>{tx.close}</Button></header>
        <p className="cf-project-agent-notice">{tx.shared}</p>
        {error && <p className="cf-project-agent-notice" role="alert">{error}</p>}
        {live && runtimeError && <p className="cf-project-agent-notice" role="alert">{runtimeError}</p>}
        {live && bound ? <>
          {onRevision && candidates.length > 0 && <div className="cf-project-agent-candidates" aria-label={tx.candidates}>
            {candidates.map((revision) => {
              const imported = !!scope && isProjectAgentRevisionImported(projectAgentRevisionKey(scope, revision));
              return <div key={revision.sourceMessageId}><span>{revision.title}</span><Button size="sm" disabled={imported} onClick={() => void add(revision)}>{imported ? tx.added : tx.add}</Button></div>;
            })}
          </div>}
          <div className="cf-project-agent-chat" onClickCapture={admitComposer} onKeyDownCapture={admitComposer}>
            <SessionPane sessionId={bound.id} visible />
            <Composer key={bound.id} onSendPrompt={sendFromComposer} onSteerPrompt={steerFromComposer} />
          </div>
        </> : <div className="cf-project-agent-suspended"><p>{tx.waiting}</p><Button onClick={() => void act(false)} disabled={busy}>{tx.open}</Button></div>}
      </section>
    </div>, document.body)}
  </div>;
}
