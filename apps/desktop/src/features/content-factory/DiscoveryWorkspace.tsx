import type { ReactNode } from "react";
import type { TopicBrief } from "./discovery";

export type DiscoveryView = "projects" | "recommendations" | "calendar" | "radar";
export interface DiscoveryWorkspaceProps {
  children: ReactNode; view: DiscoveryView; onViewChange: (view: DiscoveryView) => void;
  onOpenRadar: () => void; onCreateTopic: (brief: TopicBrief) => Promise<void>;
  existingTopics: { title: string; angle: string }[]; calendarEntryId?: string | null;
}
/** Compatibility entry; profiles own direction and source configuration. */
export { TopicBoardWorkspace as DiscoveryWorkspace } from "./TopicBoardWorkspace";
