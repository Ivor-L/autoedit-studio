import { useEffect, useRef, useState } from "react";
import { Badge, Button, Field, Panel, Select, Textarea } from "../../components/ui";
import { api } from "../../lib/api";
import { boundedStyle } from "./contentModel";
import { discovery, type ContentDirection, type TopicBatch, type TopicCandidate } from "./discovery";
import { DiscoveryQuoteDialog } from "./DirectionEditor";
import { useDiscoveryText } from "./discoveryText";
import { useDiscoveryPhase2Text } from "./discoveryPhase2Text";
import { ErrorNote, Modal } from "./FactoryParts";
import { useFactoryText } from "./text";
import { TopicCards, topicIsStale, type TopicActions } from "./TopicCandidateView";
import { useDiscoveryJob } from "./useDiscoveryJob";

// Only an owned backend job handle is persisted, never frozen briefs or evidence.
export const reangleCacheKey = (accountId: string, candidateId: string) => `nexcut.discovery.angles/${encodeURIComponent(accountId)}/${encodeURIComponent(candidateId)}`;
export const boundedTopicExclusions = (topics: { title: string; angle: string }[]) => topics.filter((topic) => topic.title.trim()).slice(0, 50).map((topic) => ({ title: topic.title.slice(0, 200), angle: topic.angle.slice(0, 300) }));
export function TopicReangle({ parent, accountId, direction, open, onClose, actions, updates }: {
  parent: TopicCandidate; accountId: string | null; direction: ContentDirection | null; open: boolean; onClose: () => void;
  actions: TopicActions; updates: Record<string, TopicCandidate>;
}) {
  const common = useDiscoveryText(), phase = useDiscoveryPhase2Text(), factoryTx = useFactoryText();
  const tx = { ...common, conflict: phase.conflict };
  const [instruction, setInstruction] = useState(""), [limit, setLimit] = useState(2);
  const [batch, setBatch] = useState<TopicBatch | null>(null), [cacheError, setCacheError] = useState(false), [reading, setReading] = useState(false);
  const alive = useRef(true), locked = useRef(false), resultVersion = useRef(0);
  const key = accountId ? reangleCacheKey(accountId, parent.id) : null;
  const job = useDiscoveryJob("topic_reangle", accountId, tx, (value) => {
    if (!value.result.batch) return;
    resultVersion.current += 1; setBatch(value.result.batch); setCacheError(false);
    try { if (key) localStorage.setItem(key, value.jobId); } catch { /* Backend result remains viewable this mount. */ }
  }, parent.id);
  const readCache = async () => {
    if (locked.current) return;
    let id: string | null = null;
    try { id = key ? localStorage.getItem(key) : null; } catch { /* Storage can be unavailable. */ }
    if (!id) return;
    locked.current = true; setReading(true); setCacheError(false);
    const at = resultVersion.current;
    try {
      const value = await discovery.job(id);
      if (alive.current && at === resultVersion.current) {
        if (value.kind !== "topic_reangle" || value.status !== "completed" || !value.result.batch) throw new Error("Invalid cached alternative job");
        setBatch(value.result.batch);
      }
    } catch { if (alive.current && at === resultVersion.current) setCacheError(true); }
    finally { locked.current = false; if (alive.current) setReading(false); }
  };
  useEffect(() => {
    alive.current = true; void readCache();
    return () => { alive.current = false; };
    // Candidate/account isolation is provided by the keyed owner; reads happen only after user entry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const stale = topicIsStale(parent, direction);
  const quote = () => {
    if (stale || !accountId || locked.current || job.busy || job.quote) return;
    locked.current = true;
    void job.requestQuote(async () => {
      const styleName = parent.brief.styleName ?? direction?.styleName;
      const style = styleName ? boundedStyle((await api.readNexcutStyle(styleName)).profile) : undefined;
      if (!alive.current) throw new Error(common.jobFailed);
      return discovery.quoteAngles({ candidateId: parent.id, limit, ...(instruction.trim() ? { instruction: instruction.trim().slice(0, 1000) } : {}),
        ...(style ? { style } : {}), ...(styleName ? { styleName } : {}), excludeTopics: boundedTopicExclusions(actions.existingTopics) });
    }).finally(() => { locked.current = false; });
  };
  if (!open) return null;
  // The existing quote dialog is the only overlay while a quote is being reviewed.
  if (job.quote) return <DiscoveryQuoteDialog title={phase.quoteTitle} quote={job.quote} tx={tx} busy={job.submitting || stale}
    canCancel={job.canCancel} error={stale ? phase.stale : job.error} onConfirm={() => { if (!stale) void job.confirm(); }} onCancel={job.cancel} />;
  return <Modal title={phase.reangle} tx={factoryTx} onClose={onClose} wide footer={<Button onClick={onClose}>{common.close}</Button>}>
    <div data-topic-reangle={parent.id} className="cf-topic-reangle">
      <Panel className="cf-topic-original"><strong>{phase.original}</strong><h3>{parent.brief.title}</h3><p>{parent.brief.angle}</p></Panel>
      <p className="cf-discovery-muted">{phase.reangleHint}</p>
      {stale ? <p role="alert">{phase.stale}</p> : null}
      <Field label={phase.instruction}><Textarea data-reangle-instruction aria-label={phase.instruction} maxLength={1000} rows={3} value={instruction}
        disabled={job.busy || stale} onChange={(event) => setInstruction(event.currentTarget.value.slice(0, 1000))} /></Field>
      <Field label={phase.count}><Select data-reangle-count aria-label={phase.count} value={limit} disabled={job.busy || stale}
        onChange={(event) => setLimit(Math.max(1, Math.min(3, Number(event.currentTarget.value))))}>
        {[1, 2, 3].map((count) => <option key={count} value={count}>{count}</option>)}
      </Select></Field>
      <p className="cf-discovery-muted">{common.styleDisclosure} {common.excludeDisclosure}</p>
      <Button data-action="quote-angles" disabled={stale || !accountId || job.busy || reading} onClick={quote}>{job.preparing ? common.quoting : phase.quote}</Button>
      {job.observing ? <p role="status">{common.running}</p> : null}
      {job.jobId && !job.observing && job.job?.status !== "completed" ? <Button data-action="resume-angles" onClick={job.resume}>{common.resume}</Button> : null}
      {job.job?.stale || batch?.stale ? <Badge tone="warning">{common.staleJob}</Badge> : null}
      <ErrorNote error={job.error} tx={factoryTx} />
      {reading ? <p role="status">{phase.loading}</p> : null}
      {cacheError ? <><ErrorNote error={phase.cachedError} tx={factoryTx} /><Button data-action="retry-angles-cache" onClick={() => void readCache()}>{phase.retry}</Button></> : null}
      {batch ? <section data-angle-batch={batch.id}><h3>{phase.alternatives}</h3>
        {!batch.items.length ? <p>{phase.noAlternatives}</p> : null}
        <TopicCards items={batch.items.map((item) => updates[item.id] ?? item)} actions={actions} direction={direction} />
      </section> : null}
    </div>
  </Modal>;
}
