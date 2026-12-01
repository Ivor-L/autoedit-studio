// Intentional calendar candidates: local projects and owned recommendations, never raw collection.
import type { CalendarInput, CalendarItem } from "./calendar";
import { discovery, type TopicCandidate } from "./discovery";
import { belongsToProfile, profileScope } from "./profileScope";
import type { ContentProject } from "./store";

export type CalendarCandidate = {
  kind: "project" | "topic";
  id: string;
  title: string;
  platform: string;
  source: Pick<CalendarInput, "title" | "platform" | "projectId" | "inspirationId" | "recommendationId">;
};

export function calendarCandidates(projects: ContentProject[], topics: TopicCandidate[], accountId: string, platform: string, untitled: string): CalendarCandidate[] {
  const owned = projects.filter((project) => (!project.calendarAccountId || project.calendarAccountId === accountId)
    && (!profileScope().profileId || belongsToProfile(project)));
  const linked = new Set(owned.map((project) => project.recommendationId || project.topicBrief?.recommendationId).filter(Boolean));
  return [
    ...owned.map((project): CalendarCandidate => {
      const title = project.title || project.topicBrief?.title || project.topic || project.inspirationTitle || untitled;
      const target = project.topicBrief?.platform || platform;
      const recommendationId = project.recommendationId || project.topicBrief?.recommendationId;
      return { kind: "project", id: project.id, title, platform: target, source: {
        title, platform: target, projectId: project.id,
        ...(recommendationId ? { recommendationId } : project.inspirationId ? { inspirationId: project.inspirationId } : {}),
      } };
    }),
    ...[...new Map(topics.map((topic) => [topic.id, topic])).values()]
      .filter((topic) => topic.feedback !== "dismissed" && !linked.has(topic.id))
      .map((topic): CalendarCandidate => ({ kind: "topic", id: topic.id, title: topic.brief.title, platform: topic.brief.platform,
        source: { title: topic.brief.title, platform: topic.brief.platform, recommendationId: topic.id } })),
  ];
}

export function calendarCandidateScheduled(candidate: CalendarCandidate, entries: CalendarItem[]): boolean {
  return entries.some((entry) => (candidate.source.projectId && entry.projectId === candidate.source.projectId)
    || (candidate.source.recommendationId && entry.recommendationId === candidate.source.recommendationId)
    || (candidate.source.inspirationId && entry.inspirationId === candidate.source.inspirationId));
}

/** Read latest and saved recommendations; never run AI or collection. */
export async function calendarTopics(): Promise<TopicCandidate[]> {
  const [latest, saved] = await Promise.allSettled([discovery.latestBatch(), discovery.topicLibrary("saved")]);
  const items = [...(latest.status === "fulfilled" ? latest.value.batch?.items ?? [] : []), ...(saved.status === "fulfilled" ? saved.value.items : [])];
  return [...new Map(items.map((item) => [item.id, item])).values()];
}
