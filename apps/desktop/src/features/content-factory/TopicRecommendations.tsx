import { useEffect, useRef, useState } from "react";
import { Badge, Button, Panel, SegmentedControl } from "../../components/ui";
import { api } from "../../lib/api";
import { boundedStyle } from "./contentModel";
import { discovery, type ContentDirection, type TopicBatch, type TopicBrief, type TopicCandidate, type TopicFeedback } from "./discovery";
import { DiscoveryQuoteDialog } from "./DirectionEditor";
import { useDiscoveryText } from "./discoveryText";
import { useDiscoveryPhase2Text } from "./discoveryPhase2Text";
import { ErrorNote } from "./FactoryParts";
import { TopicCards, TopicDetail, type TopicActions } from "./TopicCandidateView";
import { TopicFeedbackDialog } from "./TopicFeedbackDialog";
import { TopicLibraryPanel, type LibraryState } from "./TopicLibraryPanel";
import { boundedTopicExclusions, TopicReangle } from "./TopicReangle";
import { useFactoryText } from "./text";
import { discoveryError, useDiscoveryJob } from "./useDiscoveryJob";
import "./discovery-phase2.css";

type Props = {
  direction: ContentDirection | null; accountId: string | null; onOpenRadar: () => void;
  onCreateTopic: (brief: TopicBrief) => Promise<void>; existingTopics: { title: string; angle: string }[];
};
// The public component also protects standalone consumers from cross-account async state.
export function TopicRecommendations(props: Props) { return <AccountTopics key={props.accountId ?? "signed-out"} {...props} />; }
function AccountTopics({ direction, accountId, onOpenRadar, onCreateTopic, existingTopics }: Props) {
  const tx = useDiscoveryText(), phase = useDiscoveryPhase2Text(), factoryTx = useFactoryText();
  const [batch, setBatch] = useState<TopicBatch | null>(null);
  const [loading, setLoading] = useState(true), [error, setError] = useState<unknown>(null), [readAttempt, setReadAttempt] = useState(0);
  const [detail, setDetail] = useState<TopicCandidate | null>(null), [dismiss, setDismiss] = useState<TopicCandidate | null>(null);
  const [feedbackError, setFeedbackError] = useState<unknown>(null), [working, setWorking] = useState<string | null>(null);
  const [view, setView] = useState<"latest" | LibraryState>("latest"), [visited, setVisited] = useState<LibraryState[]>([]);
  const [updates, setUpdates] = useState<Record<string, TopicCandidate>>({});
  const [angleParents, setAngleParents] = useState<TopicCandidate[]>([]), [angleOpen, setAngleOpen] = useState<string | null>(null);
  const alive = useRef(true), locked = useRef(false), version = useRef(0);
  const recommendation = useDiscoveryJob("topic_recommend", accountId, tx, (job) => {
    if (job.result.batch) { version.current += 1; setBatch(job.result.batch); setLoading(false); setError(null); }
  });
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    let cancelled = false;
    const at = version.current; setLoading(true); setError(null);
    void discovery.latestBatch().then(({ batch: value }) => {
      if (!cancelled && at === version.current) setBatch(value);
    }).catch((err) => { if (!cancelled && at === version.current) setError(discoveryError(err, tx)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
    // Cache reads only on entry or explicit retry. Feedback never reruns/refetches a batch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readAttempt]);
  const quote = () => {
    if (!direction || locked.current || recommendation.busy || recommendation.quote) return;
    locked.current = true;
    void recommendation.requestQuote(async () => {
      const style = direction.styleName ? boundedStyle((await api.readNexcutStyle(direction.styleName)).profile) : undefined;
      if (!alive.current) throw new Error(tx.jobFailed);
      return discovery.quoteRecommendations({ limit: 8, ...(style ? { style } : {}), ...(direction.styleName ? { styleName: direction.styleName } : {}), excludeTopics: boundedTopicExclusions(existingTopics) });
    }).finally(() => { locked.current = false; });
  };
  const update = (item: TopicCandidate) => {
    setUpdates((old) => ({ ...old, [item.id]: item }));
    setBatch((old) => old ? { ...old, items: old.items.map((value) => value.id === item.id ? item : value) } : old);
    setDetail((old) => old?.id === item.id ? item : old);
  };
  const feedback = async (item: TopicCandidate, state: TopicFeedback, reason?: string) => {
    if (locked.current) return;
    locked.current = true; setWorking(item.id); setError(null); setFeedbackError(null);
    try {
      const result = await discovery.feedback(item.id, state, reason);
      if (alive.current) { update(result.item); if (state === "dismissed") setDismiss(null); }
    } catch (err) { if (alive.current) { const value = discoveryError(err, tx); if (state === "dismissed") setFeedbackError(value); else setError(value); } }
    finally { locked.current = false; if (alive.current) setWorking(null); }
  };
  const create = async (item: TopicCandidate) => {
    if (locked.current) return;
    locked.current = true; setWorking(item.id); setError(null);
    try {
      // Parent deduplicates/persists the exact frozen brief, opens its project, then writes feedback.
      await onCreateTopic(item.brief);
      if (alive.current) update({ ...item, feedback: "selected", feedbackReason: null });
    } catch (err) { if (alive.current) setError(discoveryError(err, tx)); }
    finally { locked.current = false; if (alive.current) setWorking(null); }
  };
  const reangle = (item: TopicCandidate) => {
    setDetail(null); setDismiss(null);
    setAngleParents((old) => old.some((value) => value.id === item.id) ? old : [...old, item]); setAngleOpen(item.id);
  };
  const actions: TopicActions = {
    working, existingTopics, onCreate: (item) => void create(item),
    onDetail: (item) => { setAngleOpen(null); setDetail(item); }, onReangle: reangle,
    onSave: (item) => void feedback(item, item.feedback === "saved" ? "none" : "saved"),
    onDismiss: (item) => {
      if (item.feedback === "dismissed") void feedback(item, "none");
      else { setAngleOpen(null); setFeedbackError(null); setDismiss(item); }
    },
  };
  const stale = batch && (batch.stale || Boolean(direction && (batch.directionId !== direction.id || batch.directionRevision !== direction.revision)));
  const selectView = (value: "latest" | LibraryState) => {
    setView(value); if (value !== "latest") setVisited((old) => old.includes(value) ? old : [...old, value]);
  };
  return <section data-topic-recommendations className="cf-discovery">
    <div className="cf-discovery-row"><strong>{tx.cached}</strong>
      <Button data-action="quote-recommendations" disabled={!direction || recommendation.busy || Boolean(recommendation.quote)} onClick={quote}>{recommendation.preparing ? tx.quoting : tx.refresh}</Button>
    </div>
    <SegmentedControl label={phase.library} className="cf-topic-segments" value={view} onChange={selectView}
      options={(["latest", "saved", "dismissed", "selected"] as const).map((value) => ({ value, label: phase[value] }))} />
    <p className="cf-discovery-muted">{tx.styleDisclosure} {tx.excludeDisclosure}</p>
    {!direction ? <p>{tx.noDirection}</p> : null}
    {recommendation.observing ? <p role="status">{tx.running}</p> : null}
    {recommendation.jobId && !recommendation.observing && recommendation.job?.status !== "completed" ? <Button onClick={recommendation.resume}>{tx.resume}</Button> : null}
    {recommendation.job?.stale ? <Badge tone="warning">{tx.staleJob}</Badge> : null}
    <ErrorNote error={error || recommendation.error} tx={factoryTx} />
    {recommendation.error ? <Button onClick={onOpenRadar}>{tx.openRadar}</Button> : null}
    <div hidden={view !== "latest"} data-topic-latest>
      {loading ? <p role="status">{tx.loading}</p> : null}
      {error && !loading ? <Button data-action="retry-latest" onClick={() => setReadAttempt((old) => old + 1)}>{phase.retry}</Button> : null}
      {batch ? <div className="cf-discovery-row cf-discovery-muted" data-topic-batch={batch.id}>
        <span>{tx.sourceCount}: {batch.sourceCount}</span><span>{tx.createdAt}: {batch.createdAt}</span>
        <span>{tx.revision}: {batch.directionRevision}</span>{stale ? <Badge tone="warning">{tx.stale}</Badge> : null}
      </div> : null}
      {!loading && !batch?.items.length ? <Panel className="cf-discovery-empty"><p>{tx.empty}</p><Button data-action="discovery-open-radar" onClick={onOpenRadar}>{tx.openRadar}</Button></Panel> : null}
      <TopicCards items={batch?.items.map((item) => updates[item.id] ?? item) ?? []} actions={actions} direction={direction} />
    </div>
    {visited.map((state) => <TopicLibraryPanel key={state} state={state} active={view === state} actions={actions} direction={direction} updates={updates} />)}
    <p className="cf-discovery-muted">{tx.feedbackHint}</p>
    {detail ? <TopicDetail item={detail} onClose={() => setDetail(null)} onReangle={reangle} /> : null}
    {dismiss ? <TopicFeedbackDialog key={dismiss.id} item={dismiss} busy={Boolean(working)} error={feedbackError}
      onSubmit={(reason) => void feedback(dismiss, "dismissed", reason)} onClose={() => { if (!working) setDismiss(null); }} /> : null}
    {angleParents.map((parent) => <TopicReangle key={parent.id} parent={updates[parent.id] ?? parent} accountId={accountId} direction={direction}
      open={angleOpen === parent.id && !recommendation.quote} onClose={() => setAngleOpen(null)} actions={actions} updates={updates} />)}
    {recommendation.quote ? <DiscoveryQuoteDialog title={tx.quoteTopics} quote={recommendation.quote} tx={tx} busy={recommendation.submitting} canCancel={recommendation.canCancel}
      error={recommendation.error} onConfirm={() => void recommendation.confirm()} onCancel={recommendation.cancel} /> : null}
  </section>;
}
