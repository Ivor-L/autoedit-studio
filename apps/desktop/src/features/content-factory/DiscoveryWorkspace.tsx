import { useEffect, useState, type ReactNode } from "react";
import { Badge, Button, Panel, SegmentedControl } from "../../components/ui";
import { discovery, type ContentDirectionInput, type DirectionState, type TopicBrief } from "./discovery";
import { DirectionEditor, directionDraft } from "./DirectionEditor";
import { useDiscoveryText } from "./discoveryText";
import { ErrorNote } from "./FactoryParts";
import { useFactoryText } from "./text";
import { TopicRecommendations } from "./TopicRecommendations";
import { AutomationPanel } from "./AutomationPanel";
import { CalendarWorkspace } from "./CalendarWorkspace";
import { useCalendarText } from "./calendarText";
import { discoveryError, useDiscoveryAccount } from "./useDiscoveryJob";
import "./discovery.css";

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

export function DiscoveryWorkspace(props: DiscoveryWorkspaceProps) {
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
  const [topicEntry, setTopicEntry] = useState(0);
  const [skipped, setSkipped] = useState(() => { try { return localStorage.getItem("nexcut.discovery.onboarding-dismissed") === "true"; } catch { return false; } });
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
      setOpen(!value.direction && !skipped);
    }).catch((err) => { if (alive) setError(discoveryError(err, tx)); });
    return () => { alive = false; };
    // Dismissal and language changes must not reload/replace an unsaved draft.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountReady, accountId]);
  const skip = () => {
    setSkipped(true); setOpen(false);
    try { localStorage.setItem("nexcut.discovery.onboarding-dismissed", "true"); } catch { /* Session dismissal still works. */ }
  };
  return <div className="cf-discovery" data-discovery-workspace>
    <Panel className="cf-discovery-summary">
      <div className="cf-discovery-row">
        <strong>{visibleState?.direction ? `${tx.direction}: ${visibleState.direction.name}` : tx.direction}</strong>
        {visibleState?.direction ? <Badge>{tx.revision} {visibleState.direction.revision}</Badge> : null}
        {visibleState ? <Button data-action="edit-direction" onClick={() => { setOpen(true); setSaved(false); }}>{visibleState.direction ? tx.edit : tx.setup}</Button> : null}
      </div>
      {!visibleState && !error ? <p className="cf-discovery-muted">{tx.loading}</p> : null}
      {error ? <><p>{tx.unavailable}</p><ErrorNote error={error} tx={factoryTx} /></> : null}
      {visibleState && !visibleState.direction ? <div>
        <p>{open ? tx.onboarding : tx.reminder}</p>
        {open ? <><p className="cf-discovery-muted">{tx.onboardingHint}</p><Button data-action="skip-direction" onClick={skip}>{tx.skip}</Button></> : null}
      </div> : null}
      {saved ? <p role="status">{tx.saved}</p> : null}
    </Panel>
    {visibleState ? <DirectionEditor key={accountId ?? "unscoped"} open={open} state={visibleState} draft={draft} onChange={setDraft} accountId={accountId} onClose={skip}
      onSaved={(value) => { setState(value); setDraft(directionDraft(value.direction ?? value.suggestedProfile)); setOpen(false); setSaved(true); }} /> : null}
    {accountReady && accountId ? <AutomationPanel key={accountId} accountId={accountId} direction={visibleState?.direction ?? null}
      onOpenRecommendations={() => { setTopicEntry((value) => value + 1); onViewChange("recommendations"); }} /> : null}
    <SegmentedControl<DiscoveryView> role="tablist" label={tx.tabs} value={view} onChange={onViewChange} options={[
      { value: "projects", label: tx.projects, controls: "cf-discovery-content" },
      { value: "recommendations", label: tx.recommendations, controls: "cf-discovery-content" },
      { value: "calendar", label: calendarTx.title, controls: "cf-discovery-content" },
      { value: "radar", label: tx.radar, controls: "cf-discovery-content" },
    ]} />
    <div id="cf-discovery-content" role="tabpanel" aria-label={view === "calendar" ? calendarTx.title : tx[view]}>
      {view === "calendar" ? <CalendarWorkspace accountId={accountId} direction={visibleState?.direction ?? null} entryId={calendarEntryId} /> : view === "recommendations" ? accountReady ? <TopicRecommendations key={`${accountId ?? "unscoped"}:${topicEntry}`} direction={visibleState?.direction ?? null} accountId={accountId} onOpenRadar={onOpenRadar}
        onCreateTopic={onCreateTopic} existingTopics={existingTopics} /> : <p role="status">{tx.loading}</p> : children}
    </div>
  </div>;
}
