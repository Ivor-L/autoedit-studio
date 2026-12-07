import type { ContentProject, ScriptDraft } from "./store";
import { belongsToProfile, profileScope } from "./profileScope";
import { projectReportInput } from "./projectReporting";

export function recentWorkTopics(projects: ContentProject[], scripts: ScriptDraft[], now = Date.now()): Array<{ title: string; angle: string }> {
  const scope = profileScope(), cutoff = now - 30 * 86400000;
  return projects.filter(project => {
    if (!belongsToProfile(project, scope) || project.archived) return false;
    const script = scripts.find(item => item.id === project.scriptId);
    if (!script?.body.trim() && !project.presenterJobId && !project.editJobId && project.manualStatus !== "done") return false;
    const at = Date.parse(projectReportInput(project).completedAt ?? project.updatedAt ?? project.createdAt);
    return Number.isFinite(at) && at >= cutoff && at <= now;
  }).map(project => ({ title: project.topicBrief?.title || project.title, angle: project.topicBrief?.angle || "" })).slice(-40);
}
