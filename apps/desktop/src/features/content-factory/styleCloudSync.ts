import { activeStyleAdjustments } from "@pi-desktop/shared";
import { api } from "../../lib/api";
import { cloudRequest } from "./cloud";
import { activeCreatorProfile, loadProfiles } from "./profileStore";
import { assertProfileScope, profileScope } from "./profileScope";
import { writingCheckPolicy, type WritingContext } from "./projectContext";

export interface StyleCloudSnapshot {
  scope: ReturnType<typeof profileScope>;
  name: string;
  revision: number;
  profileName: string;
  body: {
    confirmed: true;
    dna: NonNullable<WritingContext["style"]>["dna"];
    samples: string[];
    adjustments: Array<{ id: string; rule: string; kind: string; stage: "kept"; example?: { before: string; after: string }; profileId?: string }>;
    allow: string[];
    charsPerSecond?: number;
  };
}
function validate(snapshot: Pick<StyleCloudSnapshot, "scope" | "name" | "revision">): void {
  assertProfileScope(snapshot.scope);
  const profile = activeCreatorProfile();
  if (!profile || profile.id !== snapshot.scope.profileId || profile.styleId !== snapshot.name || profile.revision !== snapshot.revision) throw new DOMException("Style/profile changed; preview again", "AbortError");
}
/** Preview is local and free. Only indexed owned sample text crosses the IPC boundary. */
export async function previewStyleCloudSync(name: string): Promise<StyleCloudSnapshot> {
  const scope = profileScope(), profile = activeCreatorProfile();
  if (!scope.accountId || !profile || profile.id !== scope.profileId || profile.styleId !== name) throw new Error("Bind this style to the current profile first / 请先将风格绑定到当前画像");
  const seed = { scope, name, revision: profile.revision };
  const [stored, state] = await Promise.all([api.readNexcutStyle(name), api.nexcutStyleLearning(name, { action: "read-samples" })]); validate(seed);
  const dna = { languageDna: stored.profile.languageDna, structurePatterns: stored.profile.structurePatterns, cognitiveFramework: stored.profile.cognitiveFramework, writingDna: stored.profile.writingDna };
  const rules = activeStyleAdjustments(state, profile.id, profile.positioning.format?.text || "短视频口播逐字稿");
  const context: WritingContext = { profile: null, style: { name, dna, corpus: [] }, styleRules: rules, work: null };
  const rate = "charsPerSecond" in profile.defaults ? profile.defaults.charsPerSecond : undefined;
  const body: StyleCloudSnapshot["body"] = { confirmed: true, dna, samples: (state.sampleTexts ?? []).slice(0, 5).map(item => item.text),
    adjustments: rules.map(({ id, rule, kind, example, scope: ruleScope }) => ({ id, rule, kind, stage: "kept", ...(example ? { example } : {}), ...(ruleScope !== "all" ? { profileId: ruleScope.profileId } : {}) })),
    allow: writingCheckPolicy(context).allow, ...(typeof rate === "number" && Number.isFinite(rate) && rate >= 1 && rate <= 15 ? { charsPerSecond: rate } : {}) };
  if (new TextEncoder().encode(JSON.stringify(body)).length > 78000) throw new Error("Writing context too large; shorten DNA before syncing / 写作上下文过大，请精简 DNA 后同步");
  return { ...seed, profileName: profile.name, body };
}
const pending = new Map<string, Promise<void>>();
/** Explicit opt-in snapshot upload. Never upload local paths or visual/editing DNA. */
export async function confirmStyleCloudSync(snapshot: StyleCloudSnapshot): Promise<void> {
  validate(snapshot);
  const key = `${snapshot.scope.accountId}:${snapshot.scope.profileId}`;
  const prior = pending.get(key); if (prior) return prior;
  const task = (async () => {
    const owner = await api.nexcutAccountStatus(); validate(snapshot);
    if (!owner.loggedIn || owner.user?.id !== snapshot.scope.accountId) throw new DOMException("Account changed", "AbortError");
    await cloudRequest(`/profiles/${encodeURIComponent(snapshot.scope.profileId!)}/writing-context`, { method: "PUT", body: snapshot.body });
    assertProfileScope(snapshot.scope); await loadProfiles(true);
  })();
  pending.set(key, task); try { await task; } finally { if (pending.get(key) === task) pending.delete(key); }
}
