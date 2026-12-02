import { useEffect, useRef, useState } from "react";
import { Badge, Button, Panel, SegmentedControl } from "../../components/ui";
import { api } from "../../lib/api";
import { IconRefresh } from "../../components/icons";
import { boundedStyle } from "./contentModel";
import { discovery, type ContentDirection, type TopicBatch, type TopicBrief, type TopicCandidate, type TopicFeedback } from "./discovery";
import { useDiscoveryText } from "./discoveryText";
import { useDiscoveryPhase2Text } from "./discoveryPhase2Text";
import { ErrorNote } from "./FactoryParts";
import { FactorySkeleton, showInitialSkeleton } from "./FactorySkeleton";
import { TopicCards, type TopicActions } from "./TopicCandidateView";
import { TopicFeedbackDialog } from "./TopicFeedbackDialog";
import { TopicLibraryPanel, type LibraryState } from "./TopicLibraryPanel";
import { boundedTopicExclusions, TopicReangle } from "./TopicReangle";
import { useFactoryText } from "./text";
import { discoveryError } from "./useDiscoveryJob";
import { useLocalTopicJob } from "./useLocalTopicJob";
import { useLocalTopicsText } from "./localTopicsText";
import { LocalTopicScheduleDialog } from "./LocalTopicScheduleDialog";
import "./discovery-phase2.css";

type Props = {
  direction: ContentDirection | null; accountId: string | null; onOpenRadar: () => void; onEditDirection?: () => void;
  onCreateTopic: (brief: TopicBrief) => Promise<void>; existingTopics: { title: string; angle: string }[];
};
// The public component also protects standalone consumers from cross-account async state.
export function TopicRecommendations(props: Props) { return <AccountTopics key={props.accountId ?? "signed-out"} {...props} />; }
function AccountTopics({ direction, accountId, onOpenRadar, onEditDirection, onCreateTopic, existingTopics }: Props) {
  const tx = useDiscoveryText(), phase = useDiscoveryPhase2Text(), factoryTx = useFactoryText(), lt = useLocalTopicsText();
  const [batch, setBatch] = useState<TopicBatch | null>(null);
  const [loading, setLoading] = useState(true), [error, setError] = useState<unknown>(null), [readAttempt, setReadAttempt] = useState(0);
  const [initialRead, setInitialRead] = useState(true);
  const [dismiss, setDismiss] = useState<TopicCandidate | null>(null);
  const [feedbackError, setFeedbackError] = useState<unknown>(null), [working, setWorking] = useState<string | null>(null);
  const [view, setView] = useState<"latest" | LibraryState>("latest"), [visited, setVisited] = useState<LibraryState[]>([]);
  const [updates, setUpdates] = useState<Record<string, TopicCandidate>>({});
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [angleParents, setAngleParents] = useState<TopicCandidate[]>([]), [angleOpen, setAngleOpen] = useState<string | null>(null);
  const alive = useRef(true), locked = useRef(false), version = useRef(0);
  // Topics come from the local agent; the imported batch is read back from the cloud library.
  const recommendation = useLocalTopicJob(accountId, "topic_recommend", "", (job) => {
    if (!job.resultJobId) return;
    void discovery.job(job.resultJobId).then((value) => {
      if (!alive.current || !value.result.batch) return;
      version.current += 1; setBatch(value.result.batch); setLoading(false); setError(null);
    }).catch((err) => { if (alive.current) setError(discoveryError(err, tx)); });
  });
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    let cancelled = false;
    const at = version.current; setLoading(true); setError(null);
    void discovery.latestBatch().then(({ batch: value }) => {
      if (!cancelled && at === version.current) setBatch(value);
    }).catch((err) => { if (!cancelled && at === version.current) setError(discoveryError(err, tx)); })
      .finally(() => { if (!cancelled) { setLoading(false); setInitialRead(false); } });
    return () => { cancelled = true; };
    // Cache reads only on entry or explicit retry. Feedback never reruns/refetches a batch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readAttempt]);
  const generate = () => {
    if (!direction || locked.current || recommendation.running) return;
    locked.current = true;
    void (async () => {
      const style = direction.styleName ? boundedStyle((await api.readNexcutStyle(direction.styleName)).profile) : undefined;
      if (!alive.current) return;
      await recommendation.start({ kind: "topic_recommend", input: { limit: 8, ...(style ? { style } : {}), ...(direction.styleName ? { styleName: direction.styleName } : {}), excludeTopics: boundedTopicExclusions(existingTopics) } });
    })().catch((err) => { if (alive.current) setError(err); }).finally(() => { locked.current = false; });
  };
  const update = (item: TopicCandidate) => {
    setUpdates((old) => ({ ...old, [item.id]: item }));
    setBatch((old) => old ? { ...old, items: old.items.map((value) => value.id === item.id ? item : value) } : old);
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
    setDismiss(null);
    setAngleParents((old) => old.some((value) => value.id === item.id) ? old : [...old, item]); setAngleOpen(item.id);
  };
  const actions: TopicActions = {
    working, existingTopics, onCreate: (item) => void create(item),
    onReangle: reangle,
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
    <div className="cf-discovery-row">
      <SegmentedControl label={phase.library} className="cf-topic-segments settings-segment-contrast" value={view} onChange={selectView}
        options={(["latest", "saved", "dismissed", "selected"] as const).map((value) => ({ value, label: phase[value] }))} />
      <Button className="ml-auto" variant="ghost" data-action="local-topic-schedule" disabled={!accountId} onClick={() => setScheduleOpen(true)}>{lt.auto}</Button>
      <Button className="cf-topic-refresh" data-action="generate-recommendations" aria-busy={recommendation.running}
        disabled={!direction || recommendation.running} onClick={generate}>
        <IconRefresh size={16} aria-hidden /><span>{tx.refresh}</span>
      </Button>
    </div>
    {recommendation.running ? <p role="status" className="cf-discovery-row">{lt.running}
      {recommendation.job ? <Button size="sm" variant="ghost" data-action="open-topic-session" onClick={recommendation.openSession}>{lt.openSession}</Button> : null}</p> : null}
    <ErrorNote error={error || discoveryError(recommendation.error, tx)} tx={factoryTx} />
    {recommendation.error ? <Button onClick={onOpenRadar}>{tx.openRadar}</Button> : null}
    <div hidden={view !== "latest"} data-topic-latest>
      {showInitialSkeleton(loading && initialRead, Boolean(batch), error || recommendation.error) ? <FactorySkeleton variant="topics" /> : null}
      {error && !loading ? <Button data-action="retry-latest" onClick={() => setReadAttempt((old) => old + 1)}>{phase.retry}</Button> : null}
      {stale ? <Badge tone="warning">{tx.stale}</Badge> : null}
      {!loading && !error && !batch?.items.length ? <Panel className="cf-discovery-empty" >
        <p>{!direction ? tx.emptyPreferences : tx.empty}</p>
        <Button data-action={!direction && onEditDirection ? "discovery-edit-direction" : "discovery-open-radar"}
          onClick={!direction && onEditDirection ? onEditDirection : onOpenRadar}>{!direction && onEditDirection ? tx.setPreferences : tx.openRadar}</Button>
      </Panel> : null}
      <TopicCards items={batch?.items.map((item) => updates[item.id] ?? item) ?? []} actions={actions} direction={direction} />
    </div>
    {visited.map((state) => <TopicLibraryPanel key={state} state={state} active={view === state} actions={actions} direction={direction} updates={updates} />)}
    {scheduleOpen && accountId ? <LocalTopicScheduleDialog accountId={accountId} onClose={() => setScheduleOpen(false)} /> : null}
    {dismiss ? <TopicFeedbackDialog key={dismiss.id} item={dismiss} busy={Boolean(working)} error={feedbackError}
      onSubmit={(reason) => void feedback(dismiss, "dismissed", reason)} onClose={() => { if (!working) setDismiss(null); }} /> : null}
    {angleParents.map((parent) => <TopicReangle key={parent.id} parent={updates[parent.id] ?? parent} accountId={accountId} direction={direction}
      open={angleOpen === parent.id} onClose={() => setAngleOpen(null)} actions={actions} updates={updates} />)}
  </section>;
}
