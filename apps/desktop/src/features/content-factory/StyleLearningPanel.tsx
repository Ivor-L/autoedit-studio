import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { activeStyleAdjustments, styleAdjustmentNeedsConfirmation, styleNeedsRedistillation, WRITING_DNA_FIELDS,
  type StyleLearningCommand, type StyleLearningState, type WritingDnaProfile } from "@pi-desktop/shared";
import { Button, Input, Select } from "../../components/ui";
import { Composer } from "../../components/Composer";
import { SessionPane } from "../../components/SessionPane";
import { api } from "../../lib/api";
import { useAppStore } from "../../stores/app-store";
import { ACCOUNT_EVENT } from "../autoedit/AutoeditAccount";
import { usePolled } from "./shared";
import { openStyleDiscussion, parseStyleProposals, styleDiscussionPrompt, type StyleProposal } from "./styleDiscussion";
import "./style-learning.css";
import { StyleCloudSync } from "./CalendarStyleSync";
import { adoptStyleRule } from "./styleRuleAdoption";

const copy = {
  zh: { title: "风格学习", rule: "修订规则", empty: "暂无修订", add: "添加规则", rulePh: "以后都这样写…", keep: "采用", stop: "撤销", observed: "待确认", kept: "已采用", stopped: "已撤销", corpus: "本人语料", rate: "最近 10 篇改动率", rising: "最近改得比较多，要不要重新提炼一次？", redistill: "增量提炼", ready: "已有新语料可提炼", dna: "DNA 更新预览", before: "当前", after: "更新后", conflicts: "需要核对", versions: "历史版本", rollback: "回滚", chat: "调整风格", close: "收起会话", busy: "处理中…", retry: "重试", preview: "建议改动", source: "只使用本人原文；AI 初稿轻改不进语料", propose: "只分析新增本人语料并与现有 DNA 合并，保护已采用的修订规则。返回更新预览，不写入文件。", types: { word: "用词", sentence: "句式", structure: "结构", tone: "语气", avoid: "避免" } },
  en: { title: "Style learning", rule: "Adjustments", empty: "No adjustments", add: "Add rule", rulePh: "Always write like this…", keep: "Adopt", stop: "Revoke", observed: "Needs confirmation", kept: "Adopted", stopped: "Revoked", corpus: "Owned samples", rate: "Edit ratio · last 10 works", rising: "Recent drafts needed more editing. Redistill this style?", redistill: "Incremental distillation", ready: "New owned samples are ready", dna: "DNA update preview", before: "Current", after: "Proposed", conflicts: "Review conflicts", versions: "History", rollback: "Restore", chat: "Adjust style", close: "Collapse discussion", busy: "Working…", retry: "Retry", preview: "Proposed changes", source: "Owned text only; lightly edited AI drafts are not corpus", propose: "Analyze only new owned corpus, merge it with the current DNA and protect kept adjustments. Return a preview; do not write files.", types: { word: "Words", sentence: "Sentences", structure: "Structure", tone: "Tone", avoid: "Avoid" } },
};

export function StyleLearningPanel({ name, profile, onProfileChanged }: { name: string; profile?: WritingDnaProfile; onProfileChanged: () => void }) {
  const { i18n } = useTranslation(); const tx = copy[i18n.language.startsWith("zh") ? "zh" : "en"];
  const learning = usePolled(() => api.nexcutStyleLearning(name), 0, `style-learning:${name}`);
  const state = learning.data;
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null), [rule, setRule] = useState("");
  const [kind, setKind] = useState<"word" | "sentence" | "structure" | "tone" | "avoid">("tone");
  const [open, setOpen] = useState(false), [sessionId, setSessionId] = useState<string | null>(null);
  const messages = useAppStore(value => value.messages), active = useAppStore(value => value.activeSessionId);
  const running = useAppStore(value => sessionId ? Boolean(value.runningSessions[sessionId]) : false);
  const generation = useRef(0), alive = useRef(true), locked = useRef(false);
  useEffect(() => {
    alive.current = true;
    const changed = () => { generation.current++; setOpen(false); setSessionId(null); setBusy(false); };
    window.addEventListener(ACCOUNT_EVENT, changed);
    return () => { alive.current = false; generation.current++; window.removeEventListener(ACCOUNT_EVENT, changed); };
  }, [name]);
  const run = async (command: StyleLearningCommand, proposal?: Extract<StyleProposal, { rule: string }>) => {
    if (locked.current) return;
    locked.current = true; const at = generation.current; setBusy(true); setError(null);
    try {
      const next = proposal ? await adoptStyleRule(name, proposal, () => alive.current && at === generation.current) : await api.nexcutStyleLearning(name, command);
      if (!alive.current || at !== generation.current) return;
      learning.setData(next);
      if (command.action === "adopt-dna" || command.action === "rollback-dna") onProfileChanged();
    } catch (value) { if (alive.current && at === generation.current) setError(value instanceof Error ? value.message : String(value)); }
    finally { locked.current = false; if (alive.current && at === generation.current) setBusy(false); }
  };
  const openDiscussion = async (request?: string): Promise<string | null> => {
    if (!state || locked.current) return null;
    locked.current = true; const at = generation.current; setBusy(true); setError(null);
    const current = () => alive.current && at === generation.current;
    try {
      const id = await openStyleDiscussion(name, state, current);
      if (!current()) return null;
      setSessionId(id); setOpen(true);
      if (request) {
        const accepted = await useAppStore.getState().sendPrompt(styleDiscussionPrompt(name, profile, state, request), undefined, id);
        if (!accepted) throw new Error(i18n.language.startsWith("zh") ? "请求未被接受，请检查模型或待审批事项后重试。" : "Request not accepted. Check the model or pending approvals and retry.");
      }
      return id;
    } catch (value) { if (current()) setError(value instanceof Error ? value.message : String(value)); return null; }
    finally { locked.current = false; if (current()) setBusy(false); }
  };
  const adoptProposal = async (proposal: StyleProposal) => {
    if (!state) return;
    if ("profile" in proposal) {
      await run({ action: "propose-dna", input: proposal });
    } else {
      await run({ action: "propose-adjustment", input: { rule: proposal.rule, kind: proposal.kind, example: proposal.example, source: "style-chat", scope: "all", refId: proposal.id, platform: "" } }, proposal);
    }
  };
  const proposals = open && active === sessionId && !running ? messages.flatMap(parseStyleProposals) : [];
  const ratios = state?.editSignals.slice(-10) ?? [];
  const trend = ratios.slice(-3), earlier = ratios.slice(-6, -3);
  const rising = trend.length === 3 && earlier.length === 3 && trend.reduce((sum, item) => sum + item.ratio, 0) > earlier.reduce((sum, item) => sum + item.ratio, 0) + .15;
  const candidate = state?.candidate;
  return <section className={`cf-style-learning ${open ? "is-discussing" : ""}`} data-style-learning={name}>
    <div className="cf-style-learning-main">
      <header><h3>{tx.title}</h3><Button disabled={busy || !state} onClick={() => open ? setOpen(false) : void openDiscussion()}>{open ? tx.close : tx.chat}</Button></header>
      {(error || learning.error) && <div role="alert">{error ?? learning.error}<Button size="sm" onClick={() => void learning.reload()}>{tx.retry}</Button></div>}
      {state && <>
        <StyleCloudSync name={name} />
        <div className="cf-style-stat"><span>{tx.corpus}: {state.corpus.length}</span><span>{activeStyleAdjustments(state).length} / 20 {tx.kept}</span></div>
        <section aria-label={tx.rate}><h4>{tx.rate}</h4><div className="cf-edit-ratios">{ratios.map(item => <div key={item.projectId} title={`${item.projectId}: ${Math.round(item.ratio * 100)}%`}><span style={{ height: `${Math.max(3, item.ratio * 100)}%` }} /><small>{Math.round(item.ratio * 100)}%</small></div>)}</div></section>
        {rising && <p>{tx.rising}</p>}
        {(styleNeedsRedistillation(state) || rising) && <div className="cf-style-redistill"><span>{tx.ready}</span><Button disabled={busy || running} onClick={() => void openDiscussion(tx.propose)}>{tx.redistill}</Button></div>}
        <section aria-label={tx.rule}><h4>{tx.rule}</h4>
          <form onSubmit={event => { event.preventDefault(); if (rule.trim()) void run({ action: "propose-adjustment", input: { rule: rule.trim(), kind, source: "style-chat", scope: "all", refId: `manual-${Date.now()}`, platform: "" } }).then(() => setRule("")); }} className="cf-style-rule-form">
            <Input aria-label={tx.rule} placeholder={tx.rulePh} value={rule} onChange={event => setRule(event.currentTarget.value)} maxLength={1000} />
            <Select aria-label={tx.rule} value={kind} onChange={event => setKind(event.currentTarget.value as typeof kind)}>{Object.entries(tx.types).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</Select>
            <Button type="submit" disabled={busy || !rule.trim()}>{tx.add}</Button>
          </form>
          {!state.adjustments.length && <p className="cf-meta">{tx.empty}</p>}
          {state.adjustments.map(item => <article className="cf-style-adjustment" key={item.id} data-adjustment={item.id}>
            <div><strong>{item.rule}</strong><span className="cf-meta">{tx.types[item.kind]} · {tx[item.stage]} {styleAdjustmentNeedsConfirmation(item) ? "●" : ""}</span>
              {item.example && <p><del>{item.example.before}</del> → {item.example.after}</p>}</div>
            {item.stage !== "kept" && <Button size="sm" disabled={busy} onClick={() => void run({ action: "set-adjustment", id: item.id, stage: "kept", confirmed: true })}>{tx.keep}</Button>}
            {item.stage !== "stopped" && <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run({ action: "set-adjustment", id: item.id, stage: "stopped", confirmed: true })}>{tx.stop}</Button>}
          </article>)}
        </section>
        {candidate && <section data-dna-preview><h4>{tx.dna}</h4><p>{candidate.summary}</p>
          {candidate.conflicts.length > 0 && <div role="note"><strong>{tx.conflicts}</strong><ul>{candidate.conflicts.map((item, i) => <li key={i}>{item}</li>)}</ul></div>}
          {WRITING_DNA_FIELDS.filter(key => candidate.profile[key] !== profile?.[key]).map(key => <details key={key}><summary>{key}</summary><div className="cf-dna-diff"><div><strong>{tx.before}</strong><pre>{profile?.[key]}</pre></div><div><strong>{tx.after}</strong><pre>{candidate.profile[key]}</pre></div></div></details>)}
          <Button variant="primary" disabled={busy} onClick={() => void run({ action: "adopt-dna", id: candidate.id, confirmed: true })}>{tx.keep}</Button>
        </section>}
        {state.versions.length > 0 && <details><summary>{tx.versions}</summary>{state.versions.slice().reverse().map(item => <div className="cf-style-version" key={item.id}><span>{item.createdAt.slice(0, 10)} · {item.summary}</span><Button size="sm" disabled={busy} onClick={() => void run({ action: "rollback-dna", id: item.id, confirmed: true })}>{tx.rollback}</Button></div>)}</details>}
      </>}
    </div>
    {open && sessionId && active === sessionId && state && <aside className="cf-style-discussion" aria-label={tx.chat}>
      <header><h3>{tx.chat}</h3><Button size="sm" variant="ghost" onClick={() => setOpen(false)}>{tx.close}</Button></header>
      {proposals.map(proposal => <article key={proposal.id} className="cf-style-proposal"><strong>{tx.preview}</strong><p>{"rule" in proposal ? proposal.rule : proposal.summary}</p><Button size="sm" disabled={busy} onClick={() => void adoptProposal(proposal)}>{tx.keep}</Button></article>)}
      <SessionPane sessionId={sessionId} visible />
      <Composer onSendPrompt={async (content, draft, target, accepted) => {
        if (target && target !== sessionId) return false;
        const at = generation.current;
        try {
          const current = () => alive.current && generation.current === at;
          const id = await openStyleDiscussion(name, state, current);
          const latest = await api.nexcutStyleLearning(name);
          if (!current()) return false;
          return await useAppStore.getState().sendPrompt(styleDiscussionPrompt(name, profile, latest, content), draft, id, accepted);
        } catch (value) {
          if (alive.current && generation.current === at) setError(value instanceof Error ? value.message : String(value));
          return false;
        }
      }} onSteerPrompt={async (content, draft) => {
        if (useAppStore.getState().activeSessionId !== sessionId) return false;
        return useAppStore.getState().steerPrompt(styleDiscussionPrompt(name, profile, state, content), draft);
      }} />
    </aside>}
  </section>;
}
