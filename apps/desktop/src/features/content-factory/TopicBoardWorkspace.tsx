import type { ReactNode } from "react";
import { SegmentedControl } from "../../components/ui";
import type { TopicBrief, ContentDirection } from "./discovery";
import { TopicRecommendations } from "./TopicRecommendations";
import { CalendarWorkspace } from "./CalendarWorkspace";
import { useProfiles } from "./profileStore";
import { useDiscoveryText } from "./discoveryText";
import { useCalendarText } from "./calendarText";
import { useFactoryText } from "./text";
import type { DiscoveryView } from "./DiscoveryWorkspace";
import { useProfileGenerationText } from "./profileGenerationText";
import "./discovery.css";
/** Profile is the direction source of truth; no second direction editor can overwrite it. */
export function TopicBoardWorkspace({ children, view, onViewChange, onCreateTopic, onOpenRadar, existingTopics, calendarEntryId }: {
  children: ReactNode; view: DiscoveryView; onViewChange: (view: DiscoveryView) => void;
  onCreateTopic: (brief: TopicBrief) => Promise<void>; onOpenRadar: () => void;
  existingTopics: Array<{ title: string; angle: string }>; calendarEntryId?: string | null;
}) {
  const tx = useDiscoveryText(), common = useFactoryText(), { tx: ct } = useCalendarText(), { active, accountId } = useProfiles();
  const generationText = useProfileGenerationText();
  const generating = active?.generation && ["queued", "processing"].includes(active.generation.status);
  const direction: ContentDirection | null = active ? { id: active.id, revision: active.revision, updatedAt: active.updatedAt, name: active.name,
    identity: active.direction || active.positioning.identity.text, audience: active.positioning.audience.text, valueProposition: active.positioning.valueProposition.text,
    goal: active.positioning.goal.text, platform: active.platforms[0] || "", format: active.positioning.format.text, resources: active.positioning.resources.text,
    boundaries: active.boundaries.map(x => x.text).join("\n"), pillars: active.positioning.pillars, keywords: active.sources.keywords, styleName: active.styleId || undefined } : null;
  return <div className="cf-discovery" data-discovery-workspace><header className="cf-workspace-heading"><h1>{common.inspirationTitle}</h1></header>
    <SegmentedControl<DiscoveryView> className="cf-workspace-tabs settings-segment-contrast" role="tablist" label={tx.tabs} value={view} onChange={onViewChange} options={[
      { value: "projects", label: tx.projects, controls: "cf-discovery-content" }, { value: "recommendations", label: tx.recommendations, controls: "cf-discovery-content" },
      { value: "calendar", label: ct.title, controls: "cf-discovery-content" }, { value: "radar", label: tx.radar, controls: "cf-discovery-content" },
    ]} />
    <div id="cf-discovery-content" role="tabpanel" aria-label={view === "calendar" ? ct.title : tx[view]}>
      {view === "calendar" ? <CalendarWorkspace accountId={accountId} direction={direction} entryId={calendarEntryId} />
        : view === "recommendations" && generating ? <p role="status" data-profile-generating>{generationText.generating}</p>
        : view === "recommendations" ? <TopicRecommendations direction={direction} accountId={accountId} onOpenRadar={onOpenRadar} onCreateTopic={onCreateTopic} existingTopics={existingTopics} /> : children}
    </div>
  </div>;
}
