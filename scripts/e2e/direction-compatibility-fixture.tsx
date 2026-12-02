// Test-only composition of retained public direction/quote components, not an application destination.
import { useEffect, useState, type ReactNode } from "react";
import { Button, SegmentedControl } from "../../apps/desktop/src/components/ui";
import { IconSettings } from "../../apps/desktop/src/components/icons";
import { discovery, type ContentDirectionInput, type DirectionState, type TopicBrief } from "../../apps/desktop/src/features/content-factory/discovery";
import { DirectionEditor, directionDraft } from "../../apps/desktop/src/features/content-factory/DirectionEditor";
import { useDiscoveryText } from "../../apps/desktop/src/features/content-factory/discoveryText";
import { ErrorNote } from "../../apps/desktop/src/features/content-factory/FactoryParts";
import { FactorySkeleton, showInitialSkeleton } from "../../apps/desktop/src/features/content-factory/FactorySkeleton";
import { CloudError } from "../../apps/desktop/src/features/content-factory/cloud";
import { useFactoryText } from "../../apps/desktop/src/features/content-factory/text";
import { TopicRecommendations } from "../../apps/desktop/src/features/content-factory/TopicRecommendations";
import { CalendarWorkspace } from "../../apps/desktop/src/features/content-factory/CalendarWorkspace";
import { useCalendarText } from "../../apps/desktop/src/features/content-factory/calendarText";
import { discoveryError, useDiscoveryAccount } from "../../apps/desktop/src/features/content-factory/useDiscoveryJob";
import "../../apps/desktop/src/features/content-factory/discovery.css";
import { LocalTranscriptionObserver } from "../../apps/desktop/src/features/content-factory/LocalTranscriptionObserver";

export type DiscoveryView = "projects" | "recommendations" | "calendar" | "radar";
export interface DiscoveryWorkspaceProps {
  children: ReactNode;
  view: DiscoveryView;
  onViewChange: (view: DiscoveryView) => void;
  onOpenRadar: () => void;
  onCreateTopic: (brief: TopicBrief) => Promise<void>;
  existingTopics: { title: string; angle: string }[];
  calendarEntryId?: string | null;
}

export function DirectionCompatibilityFixture(props: DiscoveryWorkspaceProps) {
  const account = useDiscoveryAccount();
  // Keep manual children mounted while account status loads; only paid discovery state is scoped.
  return <AccountDiscovery {...props} accountId={account.id} accountReady={account.ready} />;
}

function AccountDiscovery({ children, view, onViewChange, onOpenRadar, onCreateTopic, existingTopics, accountId, accountReady, calendarEntryId }: DiscoveryWorkspaceProps & {
  accountId: string | null; accountReady: boolean;
}) {
  const tx = useDiscoveryText(), factoryTx = useFactoryText();
  const { tx: calendarTx } = useCalendarText();
  const [state, setState] = useState<DirectionState | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [draft, setDraft] = useState<ContentDirectionInput>(() => directionDraft());
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const [stateAccount, setStateAccount] = useState<string | null>(null);
  const visibleState = stateAccount === accountId ? state : null;
  useEffect(() => {
    if (!accountReady) return;
    let alive = true;
    setState(null); setStateAccount(accountId); setOpen(false); setSaved(false); setError(null);
    setDraft(directionDraft());
    void discovery.direction().then((value) => {
      if (!alive) return;
      setState(value); setDraft(directionDraft(value.direction ?? value.suggestedProfile));
      // Setup is explicit; first visits must never cover manual work.
    }).catch((err) => { if (alive) setError(err instanceof CloudError && err.status === 404 ? tx.unavailable : discoveryError(err, tx)); });
    return () => { alive = false; };
    // Dismissal and language changes must not reload/replace an unsaved draft.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountReady, accountId]);
  const closeEditor = () => setOpen(false);
  return <div className="cf-discovery" data-discovery-workspace>
    <header className="cf-workspace-heading"><h1>{factoryTx.inspirationTitle}</h1>
      <div className="cf-workspace-actions" aria-label={tx.preferences}>
        <Button size="sm" data-action="edit-direction" data-direction-summary disabled={!visibleState} aria-haspopup="dialog" aria-expanded={open}
          title={visibleState?.direction?.name || (error ? tx.unavailable : visibleState ? tx.notSet : tx.loading)}
          onClick={() => { setOpen(true); setSaved(false); }}><IconSettings size={16} aria-hidden />{tx.direction}</Button>

      </div>
    </header>
    <SegmentedControl<DiscoveryView> className="cf-workspace-tabs settings-segment-contrast" role="tablist" label={tx.tabs} value={view} onChange={onViewChange} options={[
      { value: "projects", label: tx.projects, controls: "cf-discovery-content" },
      { value: "recommendations", label: tx.recommendations, controls: "cf-discovery-content" },
      { value: "calendar", label: calendarTx.title, controls: "cf-discovery-content" },
      { value: "radar", label: tx.radar, controls: "cf-discovery-content" },
    ]} />
    {accountReady && accountId ? <LocalTranscriptionObserver key={`transcription:${accountId}`} /> : null}
    <div id="cf-discovery-content" role="tabpanel" aria-label={view === "calendar" ? calendarTx.title : tx[view]}>
      {view === "calendar" ? <CalendarWorkspace accountId={accountId} direction={visibleState?.direction ?? null} entryId={calendarEntryId} /> : view === "recommendations" ? accountReady ? <TopicRecommendations key={accountId ?? "unscoped"} direction={visibleState?.direction ?? null} accountId={accountId} onOpenRadar={onOpenRadar}
        onEditDirection={visibleState ? () => { setOpen(true); setSaved(false); } : undefined}
        onCreateTopic={onCreateTopic} existingTopics={existingTopics} /> : showInitialSkeleton(!accountReady, false, error) ? <FactorySkeleton variant="topics" /> : null : children}
    </div>
    {error ? <ErrorNote error={error} tx={factoryTx} /> : null}
    {saved ? <p className="cf-discovery-muted" role="status">{tx.saved}</p> : null}
    {visibleState ? <DirectionEditor key={`direction:${accountId ?? "unscoped"}`} open={open} state={visibleState} draft={draft} onChange={setDraft} accountId={accountId} onClose={closeEditor}
      onSaved={(value) => { setState(value); setDraft(directionDraft(value.direction ?? value.suggestedProfile)); setOpen(false); setSaved(true); }} /> : null}
  </div>;
}
