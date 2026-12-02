import { CloudError } from "./cloud";
import { profileEnhancement, profiles, type CreatorProfile, type ProfileEnhancementJob, type ProfileGeneration } from "./profiles";
import { assertProfileScope, profileScope } from "./profileScope";

interface Receipt { version: 1; operation: string; jobId?: string; retryOperation?: string }
const keyFor = (account: string, id: string) => `nexcut.profile.generation.${JSON.stringify([account, id])}`;
const validId = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{1,160}$/.test(v);
function read(key: string): Receipt | null {
  const raw = localStorage.getItem(key); if (!raw) return null;
  const value: unknown = JSON.parse(raw);
  if (!value || typeof value !== "object" || Array.isArray(value) || !("version" in value) || value.version !== 1 || !("operation" in value) || typeof value.operation !== "string" || !/^[A-Za-z0-9_-]{16,80}$/.test(value.operation)
    || ("jobId" in value && value.jobId !== undefined && !validId(value.jobId)) || ("retryOperation" in value && value.retryOperation !== undefined && (typeof value.retryOperation !== "string" || !/^[A-Za-z0-9_-]{16,80}$/.test(value.retryOperation)))) throw new Error("Invalid saved generation receipt");
  return value as Receipt;
}
export function checkedGenerationJob(value: ProfileEnhancementJob, profileId: string): ProfileEnhancementJob {
  if (!value || value.profileId !== profileId || !validId(value.jobId) || typeof value.quoteId !== "string" || !["queued", "processing", "completed", "failed", "cancelled", "uncertain", "credits"].includes(value.status)
    || !Number.isFinite(value.credits) || value.credits < 0 || !value.result || typeof value.result !== "object" || Array.isArray(value.result)) throw new Error("Invalid profile generation response");
  return value;
}
export async function requestProfileGeneration(profile: CreatorProfile, mode: "resume" | "regenerate", options: { timeoutMs?: number } = {}): Promise<{ job?: ProfileEnhancementJob; generation: ProfileGeneration }> {
  const scope = profileScope(); if (!scope.accountId) throw new Error("Account required");
  const key = keyFor(scope.accountId, profile.id), saved = read(key);
  const receipt: Receipt = mode === "regenerate" ? { version: 1, operation: crypto.randomUUID() } : saved ?? { version: 1, operation: crypto.randomUUID(), ...(profile.generation?.jobId ? { jobId: profile.generation.jobId } : {}) };
  localStorage.setItem(key, JSON.stringify(receipt)); // Persist BEFORE admission; interrupted acknowledgement reuses the same key.
  const controller = new AbortController(); let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_resolve, reject) => { timer = setTimeout(() => { controller.abort(); reject(new Error("Profile generation admission timed out")); }, options.timeoutMs ?? 15000); });
  try {
    if (mode === "resume" && ["queued", "processing", "uncertain"].includes(profile.generation?.status ?? "") && receipt.jobId && !receipt.retryOperation) return { generation: profile.generation! };
    let work: Promise<ProfileEnhancementJob>;
    if (mode === "resume" && receipt.jobId && (["failed", "cancelled", "credits"].includes(profile.generation?.status ?? "") || !!receipt.retryOperation)) {
      receipt.retryOperation ||= crypto.randomUUID(); localStorage.setItem(key, JSON.stringify(receipt));
      work = profileEnhancement.retry(profile.id, receipt.jobId, receipt.retryOperation);
    } else work = profiles.generate(profile.id, receipt.operation, controller.signal);
    const job = checkedGenerationJob(await Promise.race([work, deadline]), profile.id); assertProfileScope(scope);
    receipt.jobId = job.jobId; delete receipt.retryOperation; localStorage.setItem(key, JSON.stringify(receipt));
    return { job, generation: { status: job.status, jobId: job.jobId, at: new Date().toISOString(), error: job.error } };
  } catch (error) {
    assertProfileScope(scope);
    if (error instanceof CloudError && error.status === 402) return { generation: { status: "credits", ...(receipt.jobId ? { jobId: receipt.jobId } : {}), error: error.message } };
    throw error;
  } finally { clearTimeout(timer); }
}
