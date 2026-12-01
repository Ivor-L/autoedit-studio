// Explicit owned-homepage adoption. Observation/quotes never call this service.
import { api } from "../../lib/api";
import { useAppStore } from "../../stores/app-store";
import { inheritedSessionModelBinding } from "../../lib/session-model";
import { normalizeProjectPath } from "../../lib/sidebar-session-groups";
import { styleDistillPrompt } from "./contentModel";
import { profileInput, profiles, profileEnhancement, type CreatorProfile, type ProfileEnhancementJob } from "./profiles";
import { saveProfile } from "./profileStore";
import { assertProfileScope, profileScope } from "./profileScope";

export interface OwnedHomepageSample { id: string; text: string; textKind: "caption" | "transcript"; profileId: string; sourceUrl: string; homeUrl: string; provenance: "own_homepage_verified_creator" }
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
function publicUrl(value: unknown): URL | null {
  if (typeof value !== "string" || value.length > 2000) return null;
  try { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password && !url.port ? url : null; } catch { return null; }
}
function platformOf(url: URL): string | null {
  if (["www.douyin.com", "douyin.com", "v.douyin.com"].includes(url.hostname)) return "抖音";
  if (["www.xiaohongshu.com", "xiaohongshu.com", "xhslink.com", "www.xhslink.com", "xhslink.cn"].includes(url.hostname)) return "小红书";
  return null;
}
export function ownedEnhancementSamples(profile: CreatorProfile, job: ProfileEnhancementJob): OwnedHomepageSample[] {
  const extraction = job.result.styleExtraction;
  if (job.profileId !== profile.id || !["completed", "failed"].includes(job.status) || extraction?.execution !== "desktop_agent" || extraction.requiresLocalDistillation !== true || !Array.isArray(extraction.corpusIds) || !Array.isArray(job.result.corpus) || job.result.corpus.length > 15) throw new Error("No verified owned homepage corpus");
  const homes = new Set(Object.values(profile.homepageLinks).map(url => publicUrl(url)?.href).filter(Boolean));
  const result: OwnedHomepageSample[] = [], ids = new Set<string>();
  for (const raw of job.result.corpus) {
    if (!record(raw)) throw new Error("Invalid homepage corpus");
    const home = publicUrl(raw.homeUrl), source = publicUrl(raw.sourceUrl);
    if (typeof raw.id !== "string" || !/^[A-Za-z0-9_-]{1,160}$/.test(raw.id) || ids.has(raw.id)
      || raw.profileId !== profile.id || raw.provenance !== "own_homepage_verified_creator" || !["caption", "transcript"].includes(String(raw.textKind))
      || typeof raw.text !== "string" || Array.from(raw.text.trim()).length < 80 || raw.text.length > 30000
      || !extraction.corpusIds.includes(raw.id) || !home || !source || !homes.has(home.href) || !platformOf(home) || platformOf(source) !== platformOf(home)) throw new Error("Unverified or foreign homepage sample");
    ids.add(raw.id); result.push({ id: raw.id, text: raw.text.trim(), textKind: raw.textKind as "caption" | "transcript", profileId: profile.id, sourceUrl: source.href, homeUrl: home.href, provenance: "own_homepage_verified_creator" });
  }
  if (!result.length || extraction.corpusIds.length !== result.length) throw new Error("Missing owned corpus evidence");
  return result.sort((a, b) => a.id.localeCompare(b.id));
}
interface Adoption {
  version: 1; accountId: string; profileId: string; jobId: string; signature: string; styleName: string; originalStyleId: string | null; created: boolean;
  samples: Array<Omit<OwnedHomepageSample, "text">>; recorded: string[]; assigned: boolean;
  agent: "idle" | "creating" | "ready" | "submitted" | "rejected"; sessionId?: string;
  workspacePath: string; providerId: string; modelId: string;
}
const keyFor = (account: string, job: string) => `nexcut.enhance.style.${JSON.stringify([account, job])}`;
const active = new Map<string, Promise<string>>();
async function digest(text: string) { return [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].map(x => x.toString(16).padStart(2, "0")).join(""); }
function model() { const state = useAppStore.getState(), selected = state.sessions.find(session => session.id === state.activeSessionId); return inheritedSessionModelBinding({ draft: selected?.providerId && selected.modelId ? selected : state.draftConfiguration, settings: state.settings, providers: state.providers, recentModels: state.recentModels, discovered: state.providers.flatMap(p => state.providerModels[p.id] ?? []) }); }
export function enhancementAdoptionState(jobId: string): "idle" | "submitted" | "uncertain" {
  const owner = profileScope().accountId; if (!owner) return "idle";
  try { const value: unknown = JSON.parse(localStorage.getItem(keyFor(owner, jobId)) || "null"); if (!record(value)) return "idle"; return value.agent === "submitted" ? "submitted" : value.agent === "creating" ? "uncertain" : "idle"; } catch { return "uncertain"; }
}
export function adoptEnhancementStyle(profile: CreatorProfile, job: ProfileEnhancementJob, current: () => boolean): Promise<string> {
  const key = keyFor(profileScope().accountId || "", job.jobId), pending = active.get(key); if (pending) return pending;
  const task = adopt(profile, job, current); active.set(key, task);
  void task.finally(() => { if (active.get(key) === task) active.delete(key); }).catch(() => {});
  return task;
}
async function adopt(profile: CreatorProfile, job: ProfileEnhancementJob, current: () => boolean): Promise<string> {
  const scope = profileScope(), state = useAppStore.getState(), workspacePath = state.workspace?.remote ? null : normalizeProjectPath(state.workspace?.path), binding = model();
  if (!scope.accountId || scope.profileId !== profile.id || !workspacePath || !binding.providerId || !binding.modelId) throw new Error("Select a local workspace and current chat model first");
  const validate = async () => {
    assertProfileScope(scope); if (!current()) throw new DOMException("Context changed", "AbortError");
    const owner = await api.nexcutAccountStatus(); assertProfileScope(scope);
    if (!current() || !owner.loggedIn || owner.user?.id !== scope.accountId || useAppStore.getState().workspace?.remote || normalizeProjectPath(useAppStore.getState().workspace?.path) !== workspacePath || JSON.stringify(model()) !== JSON.stringify(binding)) throw new Error("Account, workspace or model changed");
  };
  await validate();
  job = await profileEnhancement.job(profile.id, job.jobId); await validate();
  const latestProfile = (await profiles.list()).profiles.find(p => p.id === profile.id); await validate();
  if (!latestProfile || (latestProfile.styleId !== profile.styleId && enhancementAdoptionState(job.jobId) === "idle" && !localStorage.getItem(keyFor(scope.accountId, job.jobId)))) throw new Error("Profile style changed; reopen the profile before adopting samples");
  profile = latestProfile;
  const samples = ownedEnhancementSamples(profile, job), signature = await digest(JSON.stringify(samples)); await validate();
  const key = keyFor(scope.accountId, job.jobId), stored: unknown = JSON.parse(localStorage.getItem(key) || "null");
  let plan: Adoption;
  if (stored !== null) {
    if (!record(stored) || stored.version !== 1 || stored.accountId !== scope.accountId || stored.profileId !== profile.id || stored.jobId !== job.jobId || stored.signature !== signature || typeof stored.styleName !== "string" || !/^Homepage-[A-Za-z0-9_-]{1,65}$/.test(stored.styleName) || !(stored.originalStyleId === null || typeof stored.originalStyleId === "string") || !Array.isArray(stored.recorded) || !stored.recorded.every(id => typeof id === "string") || !["idle", "creating", "ready", "submitted", "rejected"].includes(String(stored.agent))) throw new Error("Adoption identity changed; inspect the saved style manually");
    plan = stored as unknown as Adoption;
    if (plan.agent === "submitted") return plan.styleName;
    if (plan.agent === "creating") throw new Error("Agent admission is uncertain; inspect the existing session before retrying");
    if (plan.workspacePath !== workspacePath || plan.providerId !== binding.providerId || plan.modelId !== binding.modelId) throw new Error("Resume with the original local workspace and model");
  } else {
    const assets = await api.listNexcutStyles(); await validate();
    let name = `Homepage-${crypto.randomUUID()}`;
    for (let attempt = 0; assets.some(asset => asset.name === name); attempt++) {
      if (attempt >= 10) throw new Error("Cannot reserve a unique style name");
      name = `Homepage-${crypto.randomUUID()}`;
    }
    plan = { version: 1, accountId: scope.accountId, profileId: profile.id, jobId: job.jobId, signature, styleName: name, originalStyleId: profile.styleId, created: false, samples: samples.map(({ text: _text, ...metadata }) => metadata), recorded: [], assigned: false, agent: "idle", workspacePath, providerId: binding.providerId, modelId: binding.modelId };
  }
  const persist = () => { localStorage.setItem(key, JSON.stringify(plan)); };
  persist(); // Unique asset ownership is durable BEFORE any create or agent admission.
  if (!plan.created) {
    // createNexcutStyle is idempotent; reserved random name can only recover this adoption.
    await api.createNexcutStyle(plan.styleName); await validate(); plan.created = true; persist();
  }
  for (const sample of samples) {
    if (plan.recorded.includes(sample.id)) continue;
    const projectId = `homepage-${(await digest(`${profile.id}:${sample.id}`)).slice(0, 48)}`; await validate();
    // record-final uses a stable corpus filename/projectId; interrupted replies cannot duplicate raw files.
    await api.nexcutStyleLearning(plan.styleName, { action: "record-final", input: { projectId, platform: platformOf(new URL(sample.homeUrl)) || "", title: `${profile.name} · ${sample.homeUrl}`.slice(0, 200), text: sample.text, source: "homepage", publishedUrl: sample.sourceUrl } });
    await validate(); plan.recorded.push(sample.id); persist();
  }
  if (!plan.assigned) {
    const latest = (await profiles.list()).profiles.find(p => p.id === profile.id); await validate();
    if (!latest || (latest.styleId !== plan.originalStyleId && latest.styleId !== plan.styleName)) throw new Error("Profile style changed; the new asset is retained but will not replace it");
    await saveProfile({ ...profileInput(latest), styleId: plan.styleName }, latest); await validate(); plan.assigned = true; persist();
  }
  if (!plan.sessionId) {
    plan.agent = "creating"; persist();
    const result = await api.createSession({ title: plan.styleName, projectPath: workspacePath, mode: "agent", permissionMode: "ask", ...binding });
    await validate(); plan.sessionId = result.session.id; plan.agent = "ready"; persist();
  }
  const session = (await api.getSession(plan.sessionId, { messageLimit: 1, contentLimit: 1024 })).session; await validate();
  if (!session || session.id !== plan.sessionId || session.remoteHostKey || session.remoteWorkspace || session.worktree || session.scheduledRun || normalizeProjectPath(session.projectPath) !== workspacePath || session.providerId !== binding.providerId || session.modelId !== binding.modelId) throw new Error("Saved distillation session does not match the owned workspace/model");
  if (plan.agent === "rejected") throw new Error("The agent rejected this admission; inspect the retained session manually");
  await validate(); plan.agent = "submitted"; persist(); // Unknown prompt acknowledgements are NEVER replayed.
  const result = await api.prompt({ sessionId: plan.sessionId, viewingSessionId: state.activeSessionId, content: styleDistillPrompt({ name: plan.styleName, pastedText: true }) + "\nRead only this new owned-homepage corpus; preserve _meta source metadata. Do not change other styles or call cloud production providers. Model usage follows this session's pinned model." });
  await validate(); if (!result.accepted) { plan.agent = "rejected"; persist(); throw new Error("Agent did not accept the request; samples and profile binding were saved"); }
  return plan.styleName;
}
