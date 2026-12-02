import type { Inspiration } from "./cloud";
import { usableBreakdown } from "./breakdown";
import { belongsToProfile, profileScope, profileScopeManaged } from "./profileScope";
import { currentFactory, patchProject, type ContentProject, type WorkReference, type WorkTopicBrief } from "./store";
import { checkedTopicOptions, type WorkTopicCandidate } from "./workTopicCandidates";
import { recordWorkStep, updateWorkTopic, workTopic } from "./WorkModel";

export function safeTopicUrl(value: string): boolean {
  if (!value) return true;
  if (value.length > 2000 || /[\u0000-\u001f\u007f]/.test(value)) return false;
  try { const url = new URL(value); return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password; }
  catch { return false; }
}
function ownedWork(id: string): ContentProject | undefined {
  const project = currentFactory().projects.find(item => item.id === id);
  return project && (!profileScopeManaged() || belongsToProfile(project)) ? project : undefined;
}
/** Selecting a suggestion changes the topic only, never admits a rewrite. */
export function chooseWorkAngle(id: string, angle: string): boolean {
  if (!ownedWork(id) || !angle.trim() || angle.length > 3000) return false;
  updateWorkTopic(id, { angle });
  return true;
}
export function applyWorkTopicProposal(id: string, patch: Partial<WorkTopicBrief>, signature?: string): boolean {
  const project = ownedWork(id);
  if (!project || !signature || JSON.stringify(workTopic(project)) !== signature) return false;
  updateWorkTopic(id, patch);
  return true;
}
export function checkedWorkInspirations(value: unknown): Inspiration[] {
  if (!Array.isArray(value) || !value.every(item => item && typeof item === "object" && typeof item.id === "string" && typeof item.title === "string")) throw new Error("Invalid inspiration list");
  return value as Inspiration[];
}
export function availableWorkReferences(items: Inspiration[]): Inspiration[] {
  const scope = profileScope();
  return items.filter(item => usableBreakdown(item) && (!scope.profileId || (!item.profileId || item.profileId === scope.profileId) && item.breakdown.profileId === scope.profileId));
}
/** A reference is structural evidence, not a replacement topic or production consent. */
export function setWorkReference(id: string, inspirationId: string, items: Inspiration[]): boolean {
  const project = ownedWork(id);
  if (!project || !availableWorkReferences(items).some(item => item.id === inspirationId)) return false;
  patchProject(id, { reference: { inspirationId, mode: "structure" } });
  return true;
}
export function setWorkReferenceMode(id: string, mode: string): boolean {
  const project = ownedWork(id);
  if (!project?.reference || !["topic", "structure", "close"].includes(mode)) return false;
  patchProject(id, { reference: { ...project.reference, mode: mode as WorkReference["mode"] } });
  return true;
}
export function removeWorkReference(id: string): void {
  if (ownedWork(id)) patchProject(id, { reference: undefined });
}

/** The frozen baseline prevents a late generated batch from replacing a user's newer topic. */
export function saveWorkTopicCandidates(id: string, options: WorkTopicCandidate[], signature?: string): boolean {
  const project = ownedWork(id), valid = checkedTopicOptions(options);
  if (!project || !valid || !signature || signature.length > 100000 || JSON.stringify(workTopic(project)) !== signature) return false;
  patchProject(id, { topicCandidates: { signature, options: valid } });
  return true;
}
export function selectWorkTopicCandidate(id: string, index: number): boolean {
  const project = ownedWork(id), batch = project?.topicCandidates;
  if (!project || !batch || !Number.isInteger(index) || project.writeRequest && project.writeRequest.status !== "failed" || JSON.stringify(workTopic(project)) !== batch.signature) return false;
  const candidate = checkedTopicOptions(batch.options)?.[index];
  if (!candidate) return false;
  updateWorkTopic(id, { title: candidate.title, angle: candidate.angle, audience: candidate.audience, anchor: candidate.anchor, reason: candidate.summary });
  recordWorkStep(id, "topic", "done", candidate.title);
  patchProject(id, { title: candidate.title, activeStage: "script", startWriting: undefined, ...(project.writeRequest ? { writeRequest: undefined } : {}) });
  return true;
}
