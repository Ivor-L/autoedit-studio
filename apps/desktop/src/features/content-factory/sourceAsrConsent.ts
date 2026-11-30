import { api } from "../../lib/api";
import { CloudError, cloudRead, cloudRequest } from "./cloud";

export const SOURCE_ASR_MODEL = "qwen3-asr-flash-filetrans";
export interface SourceAsrQuote {
  sourceId: string;
  revision: string;
  model: typeof SOURCE_ASR_MODEL;
  featureKey: "nexcut_asr";
  unitCredits: number;
  maxDurationSeconds: 300;
  maxCredits: number;
  uploadDisclosure: true;
  authorized: boolean;
}
export type SourceConsentStatus = "idle" | "loading" | "review" | "authorizing" | "authorized" | "unavailable" | "changed" | "credits" | "login";
export interface SourceConsentState { status: SourceConsentStatus; quote: SourceAsrQuote | null }

export function validSourceAsrQuote(value: unknown, sourceId: string): value is SourceAsrQuote {
  if (!value || typeof value !== "object") return false;
  const q = value as Record<string, unknown>;
  return q.sourceId === sourceId && typeof q.revision === "string" && q.revision.length > 0 && q.revision.length <= 128
    && q.model === SOURCE_ASR_MODEL && q.featureKey === "nexcut_asr" && q.uploadDisclosure === true
    && typeof q.unitCredits === "number" && Number.isSafeInteger(q.unitCredits) && q.unitCredits > 0
    && Number.isSafeInteger(q.maxCredits) && q.maxCredits === 5 * q.unitCredits
    && q.maxDurationSeconds === 300 && typeof q.authorized === "boolean";
}
function sameQuote(a: SourceAsrQuote, b: SourceAsrQuote): boolean {
  return a.sourceId === b.sourceId && a.revision === b.revision && a.model === b.model
    && a.unitCredits === b.unitCredits && a.maxCredits === b.maxCredits && a.maxDurationSeconds === b.maxDurationSeconds;
}

/** Ephemeral explicit consent. Construction/reload never sends a request; no automatic POST/retry. */
export function sourceAsrConsent(sourceId: string, revision: string | undefined,
  publish: (state: SourceConsentState) => void, current: () => boolean = () => true) {
  let state: SourceConsentState = { status: "idle", quote: null };
  let epoch = 0, disposed = false, owner = "", expires = 0;
  let active: AbortController | null = null;
  const set = (status: SourceConsentStatus, quote: SourceAsrQuote | null = null) => {
    state = { status, quote }; if (!disposed && current()) publish(state);
  };
  const invalidate = () => { epoch++; active?.abort(); active = null; owner = ""; expires = 0; set("idle"); };
  const account = async () => {
    const value = await api.nexcutAccountStatus();
    if (!value.loggedIn || !value.user?.id) throw new CloudError("login", "Sign in required", 401);
    return value.user.id;
  };
  const readQuote = async (signal: AbortSignal) => {
    const capability = await cloudRead<{ version: number; execution: string; model: string; available: boolean }>("/asr/capabilities", { signal });
    if (capability?.version !== 1 || capability.execution !== "cloud" || capability.model !== SOURCE_ASR_MODEL || capability.available !== true) throw new Error("Cloud ASR unavailable");
    const quote = await cloudRead<unknown>(`/asr/sources/${encodeURIComponent(sourceId)}/quote`, { signal });
    if (!validSourceAsrQuote(quote, sourceId)) throw new Error("Invalid source ASR quote");
    if (revision && quote.revision !== revision) throw new CloudError("invalid", "Source changed", 409);
    return quote;
  };
  const perform = async (confirm: boolean) => {
    if (disposed || !current() || active || confirm && (state.status !== "review" || !state.quote)) return;
    const quoted = state.quote, at = epoch, controller = new AbortController(); active = controller;
    const valid = () => !disposed && current() && at === epoch && !controller.signal.aborted;
    set(confirm ? "authorizing" : "loading", quoted);
    try {
      const accountId = await account();
      if (!valid()) return;
      if (confirm && (accountId !== owner || Date.now() >= expires)) { set("changed"); return; }
      const latest = await readQuote(controller.signal);
      if (!valid()) return;
      if (!confirm) {
        if (await account() !== accountId || !valid()) { if (valid()) set("changed"); return; }
        owner = accountId; expires = Date.now() + 30_000;
        set(latest.authorized ? "authorized" : "review", latest); return;
      }
      if (!quoted || !sameQuote(quoted, latest)) { set("changed"); return; }
      if (await account() !== owner || !valid() || Date.now() >= expires) { if (valid()) set("changed"); return; }
      if (latest.authorized) { set("authorized", latest); return; }
      // Only this explicit confirm path authorizes; backend preflights balance without charging/submitting.
      const result = await cloudRequest<unknown>(`/asr/sources/${encodeURIComponent(sourceId)}/authorize`, {
        method: "POST", body: { revision: quoted.revision, model: quoted.model, maxCredits: quoted.maxCredits }, signal: controller.signal,
      });
      if (!valid()) return;
      if (await account() !== owner || !valid()) { if (valid()) set("changed"); return; }
      if (!validSourceAsrQuote(result, sourceId) || !sameQuote(quoted, result) || !result.authorized) throw new Error("Invalid authorization receipt");
      set("authorized", result);
    } catch (error) {
      if (valid()) set(error instanceof CloudError && error.kind === "credits" ? "credits"
        : error instanceof CloudError && error.kind === "login" ? "login"
        : error instanceof CloudError && error.status === 409 ? "changed" : "unavailable");
    } finally { if (active === controller) active = null; }
  };
  return { review: () => perform(false), confirm: () => perform(true), invalidate,
    dispose: () => { disposed = true; invalidate(); }, snapshot: () => state };
}
