import { cloudRead, cloudRequest } from "./cloud";
import type { RadarCreator } from "./cloud";
import type { EditChoices } from "../autoedit/EditOptions";
import type { ProfilePortrait } from "./profilePortraitModel";
export interface Sourced { text: string; source: "user" | "link" | "inferred" | "review" }
export interface ProfileMemory {
  id: string; kind: "topic" | "packaging" | "editing" | "avoid"; text: string;
  stage: "observed" | "testing" | "kept" | "stopped";
  evidence: Array<{ type: "edit-diff" | "review" | "user"; refId: string; at: string }>;
  confirmedByUser: boolean;
}
export interface CreatorProfileInput {
  name: string; direction?: string | null; creativePreferences?: string | null; portrait?: ProfilePortrait | null; platforms: string[]; stage: "new" | "existing"; homepageLinks: Record<string, string>;
  positioning: Record<"identity" | "audience" | "valueProposition" | "goal" | "format" | "resources", Sourced> & { pillars: string[]; differentiation?: Sourced; tone?: Sourced };
  boundaries: Sourced[]; styleId: string | null;
  sources: { keywords: string[]; creators: RadarCreator[]; platforms: string[]; transcriptionMode: "server" | "local"; schedule?: string };
  automation: { enabled: boolean; frequency: string; topicsPerRun: number; maxCreditsPerRun: number; dailyCredits: number; monthlyCredits: number; dailyRequests: number; monthlyRequests: number; notify: boolean };
  defaults: { avatarId?: string; presetId?: string; editChoices?: EditChoices; charsPerSecond?: number };
  memory: ProfileMemory[];
  audiencePains?: Sourced[]; audienceInterests?: Sourced[]; compliance?: Sourced[];
  style?: { openings: Sourced[]; rhythm: Sourced; signatures: Sourced[] };
  platformNotes?: Record<string, Sourced>;
}
export type ProfileGenerationStatus = "queued" | "processing" | "completed" | "failed" | "credits" | "cancelled" | "uncertain";
export interface ProfileGeneration { status: ProfileGenerationStatus; jobId?: string; at?: string; error?: string | null }
export interface CreatorProfile extends CreatorProfileInput { generatedFields?: Partial<Record<"positioning.pillars" | "sources.keywords" | "sources.creators", Sourced[]>>; generation?: ProfileGeneration; id: string; revision: number; createdAt: string; updatedAt: string }
export interface ProfileList { profiles: CreatorProfile[]; defaultProfileId: string }
export const PROFILE_LIMIT = 5;
export const sourced = (text = ""): Sourced => ({ text, source: "user" });
export function baselineProfile(name = "", direction = ""): CreatorProfileInput {
  return { name, direction, platforms: [], stage: "new", homepageLinks: {},
    positioning: { identity: sourced(), differentiation: sourced(), tone: sourced(), audience: sourced(), valueProposition: sourced(), goal: sourced(), format: sourced(), resources: sourced(), pillars: [] },
    boundaries: [], styleId: null, sources: { keywords: [], creators: [], platforms: [], transcriptionMode: "local" },
    automation: { enabled: false, frequency: "weekly", topicsPerRun: 3, maxCreditsPerRun: 0, dailyCredits: 0, monthlyCredits: 0, dailyRequests: 0, monthlyRequests: 0, notify: true }, defaults: {}, memory: [] };
}
export function validateProfile(input: CreatorProfileInput): void {
  if (!input.name.trim() || !(input.direction?.trim() || input.positioning.identity.text.trim())) throw new Error("Name and direction are required / 请填写画像名和方向");
  if (input.name.length > 100 || input.sources.keywords.length > 20 || input.sources.creators.length > 30) throw new Error("Profile limit exceeded / 超出画像字段上限");
}
export function profileInput(profile: CreatorProfileInput): CreatorProfileInput {
  const { name, direction, creativePreferences, portrait, platforms, stage, homepageLinks, positioning, boundaries, styleId, sources, automation, defaults, memory, audiencePains, audienceInterests, compliance, style, platformNotes } = profile;
  return structuredClone({ name, ...(direction !== undefined ? { direction } : {}), ...(creativePreferences !== undefined ? { creativePreferences } : {}), ...(portrait !== undefined ? { portrait } : {}), platforms, stage, homepageLinks, positioning, boundaries, styleId, sources, automation, defaults, memory,
    ...(audiencePains !== undefined ? { audiencePains } : {}), ...(audienceInterests !== undefined ? { audienceInterests } : {}), ...(compliance !== undefined ? { compliance } : {}), ...(style !== undefined ? { style } : {}), ...(platformNotes !== undefined ? { platformNotes } : {}) });
}
/** ProfileInput forbids memory: only explicit memory/actions may mutate it. */
export function profileWireInput(profile: CreatorProfileInput): Omit<CreatorProfileInput, "memory"> {
  const { memory: _memory, ...input } = profileInput(profile);
  return { ...input, platforms: input.platforms.length ? input.platforms : ["抖音"] };
}
export interface ProfileMemoryAction {
  id: string; kind: ProfileMemory["kind"]; text: string; stage: ProfileMemory["stage"];
  refId: string; confirmed: true;
}
const enc = encodeURIComponent;
const unwrap = (value: { profile: CreatorProfile }): CreatorProfile => value.profile;
export const profiles = {
  list: (signal?: AbortSignal) => cloudRead<ProfileList>("/profiles", { signal }),
  create: (input: CreatorProfileInput) => { validateProfile(input); return cloudRequest<{ profile: CreatorProfile }>("/profiles", { method: "POST", body: profileWireInput(input) }).then(unwrap); },
  update: (id: string, input: CreatorProfileInput, expectedRevision: number) => { validateProfile(input); return cloudRequest<{ profile: CreatorProfile }>(`/profiles/${enc(id)}`, { method: "PATCH", body: { expectedRevision, input: profileWireInput(input) } }).then(unwrap); },
  generate: (id: string, idempotencyKey: string, signal?: AbortSignal) => cloudRequest<ProfileEnhancementJob>(`/profiles/${enc(id)}/generate`, { method: "POST", body: { idempotencyKey }, signal }),
  remove: (id: string) => cloudRequest<void>(`/profiles/${enc(id)}`, { method: "DELETE" }),
  memoryAction: (id: string, input: ProfileMemoryAction) => cloudRequest<{ memory: ProfileMemory }>(`/profiles/${enc(id)}/memory/actions`, { method: "POST", body: input }),
};

export interface ProfileEnhancementInput { fetchHomepage: boolean; maxItems: number; maxDurationSeconds: number; transcribe: boolean; suggest: boolean; plan: boolean }
export interface ProfileEnhancementQuote { quoteId: string; totalCredits: number; maximumCredits: number; balance: number; expiresAt: string; stages: Array<{ id: string; title: string; credits?: number }> }
export interface ProfileEnhancementJob { jobId: string; profileId: string; quoteId: string; status: ProfileGenerationStatus; credits: number; error?: string | null; result: { profile?: CreatorProfile; corpus?: unknown[]; stages?: Record<string, unknown>; styleExtraction?: { execution: string; corpusIds: string[]; requiresLocalDistillation: boolean }; fallback?: string } }
export const profileEnhancement = {
  quote: (id: string, input: ProfileEnhancementInput) => cloudRequest<ProfileEnhancementQuote>(`/profiles/${enc(id)}/enhance/quote`, { method: "POST", body: input }),
  execute: (id: string, quoteId: string, idempotencyKey: string) => cloudRequest<ProfileEnhancementJob>(`/profiles/${enc(id)}/enhance`, { method: "POST", body: { quoteId, idempotencyKey } }),
  retry: (id: string, jobId: string, operationId: string) => cloudRequest<ProfileEnhancementJob>(`/profiles/${enc(id)}/enhance/jobs/${enc(jobId)}/retry`, { method: "POST", body: { operationId } }),
  job: (id: string, jobId: string, signal?: AbortSignal) => cloudRead<ProfileEnhancementJob>(`/profiles/${enc(id)}/enhance/jobs/${enc(jobId)}`, { signal }),
};
