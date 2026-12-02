// Additive compatibility layer while the M0 owner updates ContentProject's public type.
import type { ContentProject } from "./store";
import type { StructuredTopic, TopicOrigin, TopicReference } from "./breakdown";
export interface IterationProjectFields {
  accountId?: string; profileId?: string; origin?: TopicOrigin; reference?: TopicReference;
  manualStatus?: "done"; archived?: boolean;
}
export type IterationProject = ContentProject & IterationProjectFields;
export type IterationIdea = { topicBrief?: StructuredTopic; origin?: TopicOrigin; reference?: TopicReference };

/** Parent can call this after factory load; renderer-only view fallback never rewrites the file. */
export function legacyProfilePatch(project: IterationProject, accountId: string, defaultProfileId: string): IterationProjectFields | null {
  const owner = project.accountId || project.artifactAccountId || project.calendarAccountId;
  if (owner && owner !== accountId) return null;
  if (project.profileId && project.accountId) return null;
  return { accountId, profileId: project.profileId || defaultProfileId };
}
