import { currentFactory, patchProject } from "./store";
import { parseWriteProgress } from "./projectAgent.ts";
import { recordWorkStep } from "./WorkModel";

/** Stream text alone is not a Work mutation. Only changed progress/question semantics persist. */
export function applyWriteProgress(projectId: string, content: string): boolean {
  const project = currentFactory().projects.find(item => item.id === projectId), request = project?.writeRequest;
  if (!project || !request || request.status === "failed") return false;
  const progress = parseWriteProgress(content, request.id); if (!progress) return false;
  const status = progress.status === "waiting" ? "waiting" : "running", question = progress.status === "waiting" ? progress.question ?? request.question : undefined;
  if (request.progress === progress.step && request.status === status && request.question === question) return false;
  patchProject(projectId, { writeRequest: { ...request, progress: progress.step, status, question } });
  recordWorkStep(projectId, "script", status, progress.summary); return true;
}
