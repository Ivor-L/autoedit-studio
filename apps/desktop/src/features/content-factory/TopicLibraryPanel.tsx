import { useEffect, useRef, useState } from "react";
import { Button, Panel } from "../../components/ui";
import { discovery, type ContentDirection, type TopicCandidate } from "./discovery";
import { useDiscoveryText } from "./discoveryText";
import { useDiscoveryPhase2Text } from "./discoveryPhase2Text";
import { ErrorNote } from "./FactoryParts";
import { FactorySkeleton, showInitialSkeleton } from "./FactorySkeleton";
import { useFactoryText } from "./text";
import { discoveryError } from "./useDiscoveryJob";
import { TopicCards, type TopicActions } from "./TopicCandidateView";

export type LibraryState = "saved" | "dismissed" | "selected";
export function mergeTopicItems(before: TopicCandidate[], incoming: TopicCandidate[]): TopicCandidate[] {
  const byId = new Map(before.map((item) => [item.id, item]));
  for (const item of incoming) byId.set(item.id, item);
  return [...byId.values()];
}
// Kept mounted only after explicit selection; each state retains its free read cache.
export function TopicLibraryPanel({ state, active, actions, direction, updates }: {
  state: LibraryState; active: boolean; actions: TopicActions; direction: ContentDirection | null; updates: Record<string, TopicCandidate>;
}) {
  const tx = useDiscoveryText(), phase = useDiscoveryPhase2Text(), factoryTx = useFactoryText();
  const [items, setItems] = useState<TopicCandidate[]>([]), [cursor, setCursor] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false), [loading, setLoading] = useState(false), [error, setError] = useState<unknown>(null);
  const [initialRead, setInitialRead] = useState(true);
  const alive = useRef(true), locked = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const load = async () => {
    if (locked.current) return;
    locked.current = true; setLoading(true); setError(null);
    try {
      const page = await discovery.topicLibrary(state, loaded ? cursor ?? undefined : undefined);
      if (alive.current) { setItems((old) => mergeTopicItems(old, page.items)); setCursor(page.nextCursor); setLoaded(true); }
    } catch (err) { if (alive.current) setError(discoveryError(err, tx)); }
    finally { locked.current = false; if (alive.current) { setLoading(false); setInitialRead(false); } }
  };
  useEffect(() => { if (active && !loaded && !error) void load();
    // Only explicit tab entry loads the first page. Mutations/typing never refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
  const visible = mergeTopicItems(items.map((item) => updates[item.id] ?? item), Object.values(updates).filter((item) => item.feedback === state)).filter((item) => item.feedback === state);
  return <div hidden={!active} data-topic-library={state} className="cf-topic-library">
    {showInitialSkeleton(loading && initialRead, loaded || visible.length > 0, error) ? <FactorySkeleton variant="topics" /> : loading ? <p role="status">{phase.loading}</p> : null}<ErrorNote error={error} tx={factoryTx} />
    {error ? <Button data-action="retry-library" disabled={loading} onClick={() => void load()}>{phase.retry}</Button> : null}
    {loaded && !visible.length ? <Panel className="cf-discovery-empty">{phase.empty}</Panel> : null}
    <TopicCards items={visible} actions={actions} direction={direction} />
    {loaded && cursor && !error ? <Button data-action="more-library" disabled={loading} onClick={() => void load()}>{phase.more}</Button> : null}
  </div>;
}
