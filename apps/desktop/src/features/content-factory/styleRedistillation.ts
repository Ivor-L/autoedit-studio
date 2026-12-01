import { styleNeedsRedistillation, type StyleLearningState, type WritingDnaProfile } from "@pi-desktop/shared";
import { api } from "../../lib/api";
import { inheritedSessionModelBinding } from "../../lib/session-model";
import { normalizeProjectPath } from "../../lib/sidebar-session-groups";
import { useAppStore } from "../../stores/app-store";
import { parseStyleProposals, styleDiscussionPrompt } from "./styleDiscussion";

const admissions = new Map<string, Promise<void>>();
export async function startStyleRedistillation(name: string, profile: WritingDnaProfile, learning: StyleLearningState, accountId: string, current: () => boolean): Promise<void> {
  const key = JSON.stringify([accountId, name]);
  const existing = admissions.get(key); if (existing) return existing;
  const pending = admitStyleRedistillation(name, profile, learning, accountId, current);
  admissions.set(key, pending);
  try { await pending; } finally { if (admissions.get(key) === pending) admissions.delete(key); }
}
async function admitStyleRedistillation(name: string, profile: WritingDnaProfile, learning: StyleLearningState, accountId: string, current: () => boolean): Promise<void> {
  if (!styleNeedsRedistillation(learning)) return;
  const state = useAppStore.getState();
  const workspacePath = state.workspace?.remote ? null : normalizeProjectPath(state.workspace?.path);
  if (!workspacePath || Object.values(state.runningSessions).some(Boolean)) return;
  const validate = async () => {
    if (!current()) throw new Error("Style context changed");
    const value = await api.nexcutAccountStatus();
    if (!current() || !value.loggedIn || value.user?.id !== accountId || normalizeProjectPath(useAppStore.getState().workspace?.path) !== workspacePath) throw new Error("Style context changed");
  };
  await validate();
  const latest = await api.nexcutStyleLearning(name); await validate();
  if (!styleNeedsRedistillation(latest)) return;
  learning = latest;
  const binding = inheritedSessionModelBinding({ draft: state.draftConfiguration, settings: state.settings, providers: state.providers,
    recentModels: state.recentModels, discovered: state.providers.flatMap(provider => state.providerModels[provider.id] ?? []) });
  // No configured model is not permission to choose an arbitrary paid provider.
  if (!binding.providerId || !binding.modelId) return;
  const { session } = await api.createSession({ title: name, projectPath: workspacePath, mode: "agent", permissionMode: "ask", ...binding });
  await validate();
  const corpusSignature = learning.corpus.filter(item => !learning.distilledCorpusIds.includes(item.id)).map(item => item.id).sort().join(",");
  const job = { sessionId: session.id, accountId, workspacePath, corpusSignature, startedAt: new Date().toISOString(), status: "submitted" as const };
  // Persist admission BEFORE sending. A lost acknowledgement is never blindly replayed.
  await api.nexcutStyleLearning(name, { action: "redistillation-state", input: job }); await validate();
  const result = await api.prompt({ sessionId: session.id, content: styleDiscussionPrompt(name, profile, learning,
    "Incrementally redistill the new owned samples, preserve kept rules, and return a nexcut-style DNA preview only. Do not overwrite the style or wait for answers."), viewingSessionId: state.activeSessionId });
  if (!result.accepted && current()) await api.nexcutStyleLearning(name, { action: "redistillation-state", input: { ...job, status: "failed" } });
}

export async function collectStyleRedistillation(name: string, learning: StyleLearningState, accountId: string, current: () => boolean): Promise<boolean> {
  const job = learning.redistillation;
  if (!job || job.accountId !== accountId || job.status !== "submitted" || useAppStore.getState().runningSessions[job.sessionId]) return false;
  const { session } = await api.getSession(job.sessionId, { messageLimit: 20, contentLimit: 300_000 });
  if (!current() || !session || session.remoteHostKey || session.remoteWorkspace || normalizeProjectPath(session.projectPath) !== job.workspacePath) return false;
  const proposals = session.messages.flatMap(parseStyleProposals).filter(value => "profile" in value);
  const proposal = proposals.at(-1);
  if (!proposal || !("profile" in proposal)) return false;
  await api.nexcutStyleLearning(name, { action: "propose-dna", input: proposal });
  if (!current()) return false;
  await api.nexcutStyleLearning(name, { action: "redistillation-state", input: { ...job, status: "completed" } });
  return true;
}
