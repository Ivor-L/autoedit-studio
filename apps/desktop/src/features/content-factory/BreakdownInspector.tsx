import { useEffect, useRef, useState } from "react";
import { Badge, Button, Panel, Select, Textarea } from "../../components/ui";
import { cloud, type Inspiration } from "./cloud";
import { breakdownClient, breakdownOperationId, pendingBreakdownOperation, finishBreakdownOperation, topicFromBreakdown, usableBreakdown, type TopicReference } from "./breakdown";
import { ErrorNote, openExternal } from "./FactoryParts";
import { api } from "../../lib/api";
import { belongsToProfile, profileScope, scopeIsCurrent } from "./profileScope";
import { useProfileScope } from "./profileStore";
import { useIterationText } from "./iterationText";
import { useFactoryText } from "./text";
import { openTopicProject, projectForBreakdown } from "./flows";
import { BREAKDOWN_IDEA_SAVE_AVAILABLE, saveBreakdownIdea } from "./topicBoardIdeas";
import { MotionPresetRequest } from "./MotionPresetRequest";
import { useLocalTopicJob } from "./useLocalTopicJob";
import { useLocalTopicsText } from "./localTopicsText";
import "./iteration.css";
export function BreakdownInspector({ item, readOnly = false, onSeek, onChanged, onSaved, onStart, mode: initialMode = "structure", onModeChange }: {
  item: Inspiration; readOnly?: boolean; onSeek?: (seconds: number) => void; onChanged?: (item: Inspiration) => void;
  onSaved?: (item: Inspiration) => void; onStart?: (item: Inspiration, index: number, mode: TopicReference["mode"]) => Promise<void>;
  mode?: TopicReference["mode"]; onModeChange?: (mode: TopicReference["mode"]) => void;
}) {
  const tx = useIterationText(), common = useFactoryText(), scope = useProfileScope(), lt = useLocalTopicsText();
  const [value, setValue] = useState(item), [error, setError] = useState<unknown>(null), [busy, setBusy] = useState(false), [copied, setCopied] = useState(false);
  const [mode, setMode] = useState(initialMode), [supplement, setSupplement] = useState("");
  const [visualQuote, setVisualQuote] = useState<{ totalCredits: number; balance: number } | null>(null);
  const alive = useRef(true), lock = useRef(false), generation = useRef(0);
  // A failed/uncertain submit reuses its key on retry; never automatically replays paid work.
  const keys = useRef(new Map<string, string>());
  useEffect(() => { setValue(item); }, [item]);
  useEffect(() => {
    const owner = profileScope(), controller = new AbortController(); let stopped = false;
    void cloud.getInspiration(item.id, controller.signal).then(next => { if (!stopped && next && next.id === item.id && belongsToProfile(next, owner) && scopeIsCurrent(owner) && (!readOnly || !usableBreakdown(next) || next.breakdown.profileId === owner.profileId)) { setValue(next); onChanged?.(next); } }).catch(err => { if (!stopped && scopeIsCurrent(owner)) setError(err); });
    return () => { stopped = true; controller.abort(); };
    // Explicit open refreshes paid-state observation, never starts a job.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id, scope.epoch]);
  useEffect(() => { alive.current = true; return () => { alive.current = false; generation.current++; }; }, []);
  const accept = (next: Inspiration) => { setValue(next); onChanged?.(next); };
  const running = ["fetching", "transcribing", "analyzing"].includes(value.breakdownStatus || "");
  useEffect(() => {
    if (!running) return;
    let stopped = false, timer: ReturnType<typeof setTimeout> | undefined;
    const controller = new AbortController(), owner = profileScope();
    const poll = async () => {
      if (stopped || !scopeIsCurrent(owner)) return;
      try {
        const next = await cloud.getInspiration(item.id, controller.signal);
        if (stopped || !scopeIsCurrent(owner)) return;
        if (next) { setValue(next); onChanged?.(next); if (!["fetching", "transcribing", "analyzing"].includes(next.breakdownStatus || "")) return; }
      } catch (err) { if (stopped || !scopeIsCurrent(owner)) return; setError(err); }
      timer = setTimeout(() => void poll(), 2000);
    };
    timer = setTimeout(() => void poll(), 2000);
    return () => { stopped = true; controller.abort(); clearTimeout(timer); };
    // Status/scope/unmount stop polling; elapsed time cannot declare a pipeline failure.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id, running, scope.epoch]);
  const action = async (name: string, run: (key: string) => Promise<void>) => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError(null);
    const owner = profileScope(), at = ++generation.current;
    const durable = name === "topics" || name === "visual";
    try {
      const key = durable ? pendingBreakdownOperation(item.id, name) : keys.current.get(name) || breakdownOperationId(); keys.current.set(name, key);
      await run(key); if (scopeIsCurrent(owner)) { keys.current.delete(name); if (durable) finishBreakdownOperation(item.id, name); }
    }
    catch (err) { if (alive.current && at === generation.current && scopeIsCurrent(owner)) setError(err); }
    finally { lock.current = false; if (alive.current && at === generation.current && scopeIsCurrent(owner)) setBusy(false); }
  };
  const ready = usableBreakdown(value), data = ready ? value.breakdown : null;
  const currentTopics = belongsToProfile(value, scope) && data?.profileId === scope.profileId;
  // Topics are chosen by the local agent for the current profile; the cloud breakdown carries none.
  const topicsJob = useLocalTopicJob(scope.accountId, "breakdown", item.id, () => {
    const owner = profileScope();
    void cloud.getInspiration(item.id).then(next => { if (alive.current && next && scopeIsCurrent(owner)) accept(next); }).catch(err => { if (alive.current) setError(err); });
  });
  // A fresh breakdown of the current profile gets its topics once, automatically. Anything else
  // (another profile's breakdown, a failed run) waits for the explicit button.
  const freshWithoutTopics = !readOnly && ready && currentTopics && !data?.topics.length;
  const canGenerateTopics = !readOnly && ready && (!currentTopics || !data?.topics.length) && !topicsJob.running;
  useEffect(() => {
    if (freshWithoutTopics && !topicsJob.job && !topicsJob.running) void topicsJob.start({ kind: "breakdown", inspiration: value, trigger: "auto" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [freshWithoutTopics, topicsJob.job, item.id, scope.epoch]);
  const [presetOpen, setPresetOpen] = useState(false);
  useEffect(() => { setPresetOpen(false); }, [item.id, scope.epoch]);
  return <div className="iteration-breakdown" data-breakdown={item.id} aria-busy={busy || running}>
    <div className="iteration-topic-actions" style={{ opacity: 1 }}>
      {value.breakdownStatus ? <Badge>{tx[value.breakdownStatus]}</Badge> : null}
      {typeof value.actualCredits === "number" ? <span>{tx.actualCredits}: {value.actualCredits}</span> : null}
      {data ? <Badge>{data.sourceQuality === "transcript" ? tx.transcriptQuality : tx.textQuality}</Badge> : null}
    </div>
    <ErrorNote error={error || value.breakdownError} tx={common} />
    {!readOnly && value.breakdownStatus === "credits" ? <Button onClick={() => void action("recharge", async () => { const owner = profileScope(); const account = await api.nexcutAccountStatus(); if (scopeIsCurrent(owner) && account.user?.id === owner.accountId && account.rechargeUrl) openExternal(account.rechargeUrl); })}>{tx.credits} ↗</Button> : null}
    {!readOnly && !ready && !running ? <>
      {value.breakdownStatus === "no_content" ? <Textarea aria-label={tx.supplement} value={supplement} onChange={e => setSupplement(e.currentTarget.value)} /> : null}
      <Button disabled={busy || (value.breakdownStatus === "no_content" && !supplement.trim())} data-action="start-breakdown" onClick={() => void action("breakdown", async key => { const owner = profileScope(); const next = supplement.trim() ? await breakdownClient.supplement(value.id, supplement.trim()) : await breakdownClient.start(value.id); if (scopeIsCurrent(owner) && alive.current) accept(next.inspiration); })}>{value.breakdownStatus ? tx.retry : tx.breakdown}</Button>
    </> : null}
    {!readOnly && running ? <Button disabled={busy} onClick={() => void action("cancel", async () => { const owner = profileScope(); const next = await breakdownClient.cancel(value.id); if (alive.current && scopeIsCurrent(owner)) accept(next.inspiration); })}>{tx.cancel}</Button> : null}
    {!ready ? <p className="iteration-status">{running ? tx[value.breakdownStatus!] : tx.oldBreakdown}</p> : null}
    {data ? <>
      <p><strong>{data.oneLiner}</strong></p>
      <section><h3>{tx.hook}</h3><blockquote>{data.hook.quote}</blockquote><Badge>{data.hook.type}</Badge><p>{data.hook.why}</p></section>
      <section><h3>{tx.timeline}</h3>{data.segments.map((segment, index) => <div key={index}>
        {typeof segment.start === "number" && onSeek ? <Button size="sm" data-seek={segment.start} onClick={() => onSeek(segment.start!)}>{segment.start}s{typeof segment.end === "number" ? `–${segment.end}s` : ""}</Button> : null}
        <strong>{segment.role}</strong><p>{segment.summary}</p>
      </div>)}</section>
      <div className="iteration-factors">{(["reusable", "notReusable"] as const).map(kind => <section key={kind}><h3>{tx[kind]}</h3><ul>{data.whyViral[kind].map((text, i) => <li key={i}>{text}</li>)}</ul></section>)}</div>
      {data.commentNeeds?.length ? <section><h3>{tx.commentNeeds}</h3><ul>{data.commentNeeds.map((text, i) => <li key={i}>{text}</li>)}</ul></section> : null}
      <section><h3>{tx.template}</h3><pre>{data.template}</pre><Button size="sm" onClick={() => void navigator.clipboard.writeText(data.template).then(() => setCopied(true)).catch(setError)}>{copied ? tx.copied : tx.copy}</Button></section>
      <FieldMode />
      {topicsJob.running ? <p role="status" className="iteration-status">{lt.breakdownRunning} <Button size="sm" variant="ghost" data-action="open-topic-session" onClick={topicsJob.openSession}>{lt.openSession}</Button></p> : null}
      {topicsJob.error && !topicsJob.running ? <ErrorNote error={topicsJob.error} tx={common} /> : null}
      {canGenerateTopics && (!currentTopics || topicsJob.job?.status === "failed") ? <Button data-action="regenerate-breakdown-topics" disabled={busy} onClick={() => void topicsJob.start({ kind: "breakdown", inspiration: value })}>{currentTopics ? lt.generate : tx.regenerate}</Button> : null}
      {!readOnly && !BREAKDOWN_IDEA_SAVE_AVAILABLE ? <p className="iteration-status">{tx.ideaSaveUnavailable}</p> : null}
      <section className="iteration-breakdown-topics" data-breakdown-topic-choices tabIndex={-1} aria-label={tx.chooseTopic}><h3>{tx.chooseTopic}</h3>{data.topics.map((topic, index) => <Panel key={index} className="iteration-breakdown-topic" data-breakdown-topic={index}>
        <strong>{topic.title}</strong><p>{topic.angle}</p>
        {topic.audience ? <p className="iteration-status">{lt.audience}：{topic.audience}</p> : null}
        <p className="iteration-status">{topic.why}</p>
        {topic.titleExample ? <p className="iteration-status">{lt.titleExample}：{topic.titleExample}</p> : null}
        {!readOnly ? <div className="iteration-topic-actions" style={{ opacity: 1 }}>
          <Button size="sm" disabled={busy || !currentTopics || !BREAKDOWN_IDEA_SAVE_AVAILABLE} title={BREAKDOWN_IDEA_SAVE_AVAILABLE ? undefined : tx.ideaSaveUnavailable} data-action="save-breakdown-topic" onClick={() => void action(`save:${index}`, async () => { const owner = profileScope(); const saved = await saveBreakdownIdea(value, index, mode); if (alive.current && scopeIsCurrent(owner)) onSaved?.(saved); })}>{tx.saveIdea}</Button>
          <Button size="sm" variant="primary" disabled={busy || !currentTopics} data-action="start-breakdown-topic" onClick={() => void action(`start:${index}`, async () => { topicFromBreakdown(value, index, mode); if (onStart) await onStart(value, index, mode); else { const owner = profileScope(); const id = await projectForBreakdown(value, index, mode); if (alive.current && scopeIsCurrent(owner)) openTopicProject(id); } })}>{tx.start}</Button>
        </div> : null}
      </Panel>)}</section>
      <section><h3>{tx.visual}</h3>{data.visual ? <><p>{data.visual.cuts} / {data.visual.avgShotSec}s · {data.visual.subtitleStyle}</p><ul>{data.visual.notes.map((note, i) => <li key={i}>{note}</li>)}</ul>{!readOnly && currentTopics ? <Button data-action="request-motion-preset" onClick={() => setPresetOpen(true)}>{tx.makeMotionPreset}</Button> : null}</> : !readOnly ? <Button data-action="visual-breakdown" disabled={busy} onClick={() => void action(visualQuote ? "visual" : "visual-quote", async key => {
        const owner = profileScope();
        if (!visualQuote) { const quote = await breakdownClient.quoteVisual(value.id); if (alive.current && scopeIsCurrent(owner)) setVisualQuote(quote); return; }
        const next = await breakdownClient.visual(value.id, key); if (!alive.current || !scopeIsCurrent(owner)) return;
        if (next.status === "completed" && next.inspiration) { accept(next.inspiration); setVisualQuote(null); } else throw new Error(next.error || tx.operationPending);
      })}>{visualQuote ? `${tx.visual} · ${visualQuote.totalCredits} ${tx.cost}` : tx.visual}</Button> : null}</section>
    </> : null}
    {presetOpen && !readOnly && currentTopics && data?.visual ? <MotionPresetRequest key={`${scope.epoch}:${value.id}`} item={value} onClose={() => setPresetOpen(false)} /> : null}
  </div>;
  function FieldMode() { return <label>{tx.referenceMode}<Select aria-label={tx.referenceMode} value={mode} disabled={readOnly} onChange={e => { const next = e.currentTarget.value as TopicReference["mode"]; setMode(next); onModeChange?.(next); }}>{(["topic", "structure", "close"] as const).map(m => <option key={m} value={m}>{tx.modes[m]}</option>)}</Select></label>; }
}
