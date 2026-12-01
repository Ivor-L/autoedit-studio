import type { Inspiration } from "./cloud";
import type { TopicCandidate } from "./discovery";
import type { CalendarItem } from "./calendar";
import { WORK_STAGES, type ContentProject, type ScriptDraft, type WorkStage, type WorkStepStatus } from "./store";
import { inspirationSource } from "./contentModel";
import { workStageStatus } from "./WorkModel";
import { belongsToProfile, profileScope, type ProfileScope } from "./profileScope";
import type { IterationProject } from "./iterationProject";
export type BoardColumn = "todo" | "doing" | "done";
export type BoardStage = WorkStage | "completed" | "source" | "production";
export interface TopicBoardCard {
  key: string; kind: "project" | "candidate" | "inspiration" | "idea" | "calendar"; id: string; title: string; angle: string;
  column: BoardColumn; project?: IterationProject; source?: Inspiration; candidate?: TopicCandidate; calendar?: CalendarItem;
  stage: BoardStage; stageStatus: WorkStepStatus; failed: boolean; archived: boolean; similar?: string;
}
/** Work owns stage semantics. The board only selects the actual outstanding stage and column. */
function projectProgress(project: ContentProject, script?: ScriptDraft): Pick<TopicBoardCard, "stage" | "stageStatus" | "column" | "failed"> {
  const states = workStageStatus(project, script);
  if (project.manualStatus === "done" || ["done", "completed"].includes(project.editStatus || ""))
    return { stage: "completed", stageStatus: "done", column: "done", failed: false };
  // A real failure/running stage must remain visible even on incomplete legacy works.
  const stage = WORK_STAGES.find(stage => states[stage] === "failed")
    ?? WORK_STAGES.find(stage => states[stage] === "running" || states[stage] === "waiting")
    ?? WORK_STAGES.find(stage => states[stage] !== "done");
  if (!stage) return { stage: "completed", stageStatus: "done", column: "done", failed: false };
  const stageStatus = states[stage];
  const unstarted = stageStatus === "idle" && ["topic", "script"].includes(stage)
    && !script?.body.trim() && !project.scriptSkipped && !project.writeRequest && !project.writingStartedAt
    && !project.recordedVideo && !project.presenterStatus && !project.editStatus && !project.presenterJobId && !project.editJobId
    && !project.editSkipped && !project.coverSkipped && !project.publishRecords?.length
    && !(project.steps ?? []).some(step => step.stage !== "topic" && step.status !== "idle");
  return { stage, stageStatus, column: unstarted ? "todo" : "doing", failed: stageStatus === "failed" };
}
const originKey = (kind: string, id: string) => `${kind}:${id}`;
/** An origin owns one visible card. Projects win over every source/linked calendar representation. */
export function buildTopicBoard(input: { projects: ContentProject[]; scripts: ScriptDraft[]; sources: Inspiration[]; candidates?: TopicCandidate[]; calendar?: CalendarItem[] }, scope: ProfileScope = profileScope()): TopicBoardCard[] {
  const projects = (input.projects as IterationProject[]).filter(p => belongsToProfile(p, scope));
  const sources = input.sources.filter(s => belongsToProfile(s, scope));
  const bySource = new Map(sources.map(s => [s.id, s]));
  const owned = new Set<string>();
  const cards: TopicBoardCard[] = [];
  for (const project of projects) {
    const keys = [originKey("project", project.id)];
    if (project.origin) keys.push(originKey(project.origin.kind, project.origin.id));
    if (project.recommendationId) keys.push(originKey("recommendation", project.recommendationId));
    if (project.inspirationId) keys.push(originKey("inspiration", project.inspirationId));
    if (project.calendarEntryId) keys.push(originKey("calendar", project.calendarEntryId));
    // Different breakdown topics may share one source; do not collapse their projects.
    const identity = project.origin ? originKey(project.origin.kind, project.origin.id) : project.recommendationId ? originKey("recommendation", project.recommendationId) : originKey("project", project.id);
    if (owned.has(identity)) continue;
    keys.forEach(k => owned.add(k));
    if (project.reference?.inspirationId) owned.add(originKey("inspiration", project.reference.inspirationId));
    const source = project.inspirationId ? bySource.get(project.inspirationId) : undefined;
    const script = input.scripts.find(s => s.id === project.scriptId);
    const progress = projectProgress(project, script);
    cards.push({ key: originKey("project", project.id), kind: "project", id: project.id, title: project.title,
      angle: project.topicBrief?.angle || project.topic || "", project, source,
      ...progress, archived: !!project.archived });
  }
  for (const candidate of input.candidates ?? []) {
    if (!scope.accountId || !scope.profileId) continue;
    if (candidate.feedback !== "saved" || owned.has(originKey("recommendation", candidate.id))) continue;
    owned.add(originKey("recommendation", candidate.id));
    cards.push({ key: originKey("recommendation", candidate.id), kind: "candidate", id: candidate.id, title: candidate.brief.title, angle: candidate.brief.angle, candidate, column: "todo", stage: "script", stageStatus: "idle", failed: false, archived: false });
  }
  for (const source of sources) {
    const origin = (source as Inspiration & { origin?: { kind: string; id: string } }).origin;
    if (owned.has(originKey("inspiration", source.id)) || (origin && owned.has(originKey(origin.kind, origin.id)))) continue;
    // Radar only joins the board once explicitly admitted for breakdown; never bills historical sources.
    if (inspirationSource(source) === "radar" && !source.breakdownStatus) continue;
    owned.add(originKey("inspiration", source.id));
    if (origin) owned.add(originKey(origin.kind, origin.id));
    const failed = ["failed", "credits", "no_content"].includes(source.breakdownStatus || "");
    const running = ["fetching", "transcribing", "analyzing"].includes(source.breakdownStatus || "");
    cards.push({ key: originKey("inspiration", source.id), kind: inspirationSource(source) === "manual" && !source.asTemplate ? "idea" : "inspiration", id: source.id,
      title: source.title || source.body.slice(0, 80), angle: source.breakdown?.oneLiner || source.summary || "", source,
      column: "todo", stage: failed || running ? "source" : "script",
      stageStatus: failed ? "failed" : running ? "running" : "idle", failed, archived: false });
  }
  for (const item of input.calendar ?? []) {
    if (!scope.accountId || !scope.profileId) continue;
    if (item.projectId || owned.has(originKey("calendar", item.id)) || (item.recommendationId && owned.has(originKey("recommendation", item.recommendationId))) || (item.inspirationId && owned.has(originKey("inspiration", item.inspirationId)))) continue;
    owned.add(originKey("calendar", item.id));
    cards.push({ key: originKey("calendar", item.id), kind: "calendar", id: item.id, title: item.topicBrief?.title || item.title, angle: item.topicBrief?.angle || item.notes,
      calendar: item, column: item.status === "planned" ? "todo" : "doing",
      stage: item.status === "planned" ? "script" : item.status === "ready" ? "edit" : "production",
      stageStatus: item.status === "failed" ? "failed" : item.status === "generating" ? "running" : ["blocked", "uncertain"].includes(item.status) ? "waiting" : "idle",
      failed: item.status === "failed", archived: false });
  }
  // Deterministic keyword-overlap fallback: warn, never prevent an intentional topic.
  const tokens = (s: string) => new Set((s.toLowerCase().match(/[a-z0-9]{2,}|[\u3400-\u9fff]/g) || []));
  for (const card of cards.filter(c => c.column === "todo")) {
    const a = tokens(card.title + card.angle);
    const similar = cards.find(other => {
      if (other.column === "todo" || other.archived) return false;
      const b = tokens(other.title + other.angle), shared = [...a].filter(t => b.has(t)).length;
      return shared >= 3 && shared / Math.max(1, Math.min(a.size, b.size)) >= 0.7;
    });
    if (similar) card.similar = similar.title;
  }
  return cards;
}
