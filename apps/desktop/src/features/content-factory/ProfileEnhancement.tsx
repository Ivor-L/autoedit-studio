import { useEffect, useRef, useState } from "react";
import { Button, Checkbox } from "../../components/ui";
import { profileEnhancement, type CreatorProfile, type ProfileEnhancementInput, type ProfileEnhancementJob, type ProfileEnhancementQuote } from "./profiles";
import { adoptEnhancementStyle, enhancementAdoptionState, ownedEnhancementSamples } from "./enhancementStyle";
import { loadProfiles } from "./profileStore";
import { profileScope, scopeIsCurrent } from "./profileScope";
import { ErrorNote } from "./FactoryParts";
import { useFactoryText } from "./text";
import { useIterationText } from "./iterationText";
interface Pending { quote: ProfileEnhancementQuote; id: string; attempted: boolean; jobId?: string; retryId?: string }
const keyFor = (id: string) => `nexcut.profile.enhance.${JSON.stringify([profileScope().accountId, id])}`;
function recover(key: string): Pending | null {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(key) || "null");
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const p = raw as Partial<Pending>;
    return typeof p.id === "string" && /^[A-Za-z0-9_-]{16,80}$/.test(p.id) && typeof p.quote?.quoteId === "string" && p.attempted === true ? p as Pending : null;
  } catch { return null; }
}
/** Quote is read-only; an interrupted admission is never retried without another explicit click. */
export function ProfileEnhancement({ profile, onUpdated, homepageRequested = false }: { profile: CreatorProfile; onUpdated: () => void; homepageRequested?: boolean }) {
  const tx = useIterationText(), common = useFactoryText(), key = keyFor(profile.id);
  const [input, setInput] = useState<ProfileEnhancementInput>({ fetchHomepage: homepageRequested && profile.stage === "existing", maxItems: 3, maxDurationSeconds: 300, transcribe: true, suggest: true, plan: true });
  const [pending, setPending] = useState<Pending | null>(() => recover(key)), [job, setJob] = useState<ProfileEnhancementJob | null>(null), [error, setError] = useState<unknown>(null), [busy, setBusy] = useState(false);
  const [observations, setObservations] = useState(0), [adoption, setAdoption] = useState(() => pending?.jobId ? enhancementAdoptionState(pending.jobId) : "idle");
  const lock = useRef(false), alive = useRef(true), latest = useRef(pending); latest.current = pending;
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (!pending?.jobId) return;
    const owner = profileScope(), controller = new AbortController(), deadline = Date.now() + 300000;
    let stopped = false, timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      if (stopped || !scopeIsCurrent(owner)) return;
      if (Date.now() >= deadline) { setError(tx.deadline); return; }
      try {
        const value = await profileEnhancement.job(profile.id, pending.jobId!, controller.signal);
        if (stopped || !alive.current || !scopeIsCurrent(owner)) return;
        setJob(value);
        if (value.status === "completed") {
          await loadProfiles(true);
          if (!stopped && alive.current && scopeIsCurrent(owner) && !value.result.styleExtraction?.requiresLocalDistillation) { localStorage.removeItem(key); setPending(null); onUpdated(); }
          return;
        }
        if (["failed", "cancelled"].includes(value.status)) { setError(value.error || tx.failed); return; }
      } catch (err) { if (stopped || !scopeIsCurrent(owner)) return; setError(err); }
      timer = setTimeout(() => void poll(), 2000);
    };
    void poll(); return () => { stopped = true; controller.abort(); clearTimeout(timer); };
    // Job polling only observes. Changes in editor callbacks never restart the deadline.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending?.jobId, key, observations]);
  const run = async () => {
    if (lock.current) return; lock.current = true; setBusy(true); setError(null); const owner = profileScope();
    try {
      const p = latest.current;
      if (!p) { const quote = await profileEnhancement.quote(profile.id, input); if (alive.current && scopeIsCurrent(owner)) setPending({ quote, id: crypto.randomUUID(), attempted: false }); }
      else {
        if (!p.attempted && Date.parse(p.quote.expiresAt) <= Date.now()) throw new Error(common.retry);
        const admitted = { ...p, attempted: true }; localStorage.setItem(key, JSON.stringify(admitted)); setPending(admitted);
        const value = await profileEnhancement.execute(profile.id, p.quote.quoteId, p.id);
        if (!alive.current || !scopeIsCurrent(owner)) return;
        const accepted = { ...admitted, jobId: value.jobId }; localStorage.setItem(key, JSON.stringify(accepted)); setPending(accepted); setJob(value);
      }
    } catch (err) { if (alive.current && scopeIsCurrent(owner)) setError(err); }
    finally { lock.current = false; if (alive.current && scopeIsCurrent(owner)) setBusy(false); }
  };
  const stages = job ? Object.values(job.result.stages || {}) : [];
  const statuses = stages.map(stage => stage && typeof stage === "object" && "status" in stage ? String(stage.status) : "unknown");
  const retryable = job?.status === "failed" && statuses.includes("failed") && statuses.every(status => ["completed", "failed"].includes(status));
  let adoptable = false;
  if (job) { try { adoptable = ownedEnhancementSamples(profile, job).length > 0; } catch { /* Ineligible evidence never becomes a style. */ } }
  const retryStages = async () => {
    if (!retryable || !pending?.jobId || !job || lock.current) return;
    lock.current = true; setBusy(true); setError(null); const owner = profileScope();
    try {
      const saved = { ...pending, retryId: pending.retryId || crypto.randomUUID() }; localStorage.setItem(key, JSON.stringify(saved)); setPending(saved);
      const value = await profileEnhancement.retry(profile.id, pending.jobId, saved.retryId);
      if (!alive.current || !scopeIsCurrent(owner)) return;
      if (value.jobId !== job.jobId || value.profileId !== profile.id) throw new Error("Enhancement retry changed identity");
      setJob(value); const accepted = { ...saved, retryId: undefined }; localStorage.setItem(key, JSON.stringify(accepted)); setPending(accepted); setObservations(n => n + 1);
    } catch (err) { if (alive.current && scopeIsCurrent(owner)) setError(err); }
    finally { lock.current = false; if (alive.current && scopeIsCurrent(owner)) setBusy(false); }
  };
  const adopt = async () => {
    if (!job || !adoptable || lock.current) return;
    lock.current = true; setBusy(true); setError(null); const owner = profileScope();
    try { await adoptEnhancementStyle(profile, job, () => alive.current && scopeIsCurrent(owner)); if (alive.current && scopeIsCurrent(owner)) { setAdoption(enhancementAdoptionState(job.jobId)); onUpdated(); } }
    catch (err) { if (alive.current && scopeIsCurrent(owner)) { setError(err); setAdoption(enhancementAdoptionState(job.jobId)); } }
    finally { lock.current = false; if (alive.current && scopeIsCurrent(owner)) setBusy(false); }
  };
  return <section data-profile-enhancement><h3>{tx.enhance}</h3>
    {profile.stage === "existing" ? <Checkbox disabled={!!pending || busy} label={tx.fromHomepage} checked={input.fetchHomepage} onChange={e => setInput(v => ({ ...v, fetchHomepage: e.currentTarget.checked }))} /> : null}
    <ErrorNote error={error} tx={common} />
    {job ? <p role="status">{job.status === "completed" ? tx.done : job.status === "failed" ? tx.failed : job.status === "cancelled" ? tx.cancel : tx.analyzing} · {tx.actualCredits}: {job.credits}</p> : null}
    {job?.result.fallback ? <p role="status">{job.result.fallback}</p> : null}
    {retryable ? <Button disabled={busy} data-action="retry-profile-enhancement" onClick={() => void retryStages()}>{tx.retryFailedStages}</Button> : null}
    {job?.status === "failed" && !retryable ? <p role="status">{tx.enhanceManualReview}</p> : null}
    {adoptable ? <><Button data-action="adopt-enhancement-style" disabled={busy || adoption !== "idle"} onClick={() => void adopt()}>{tx.adoptOwnedSamples}</Button><p role="status">{adoption === "idle" ? tx.adoptOwnedHint : tx.localDistillSubmitted}</p></> : null}
    {pending?.attempted && !pending.jobId ? <p role="status">{tx.operationPending}</p> : null}
    <div className="iteration-board-controls"><Button disabled={busy || !!pending?.jobId} data-action="profile-enhance" onClick={() => void run()}>{pending ? `${pending.attempted ? tx.retry : tx.execute} · ${pending.quote.maximumCredits ?? pending.quote.totalCredits} ${tx.cost}` : tx.quote}</Button>
      {pending && !pending.attempted ? <Button onClick={() => setPending(null)}>{tx.cancel}</Button> : null}</div>
  </section>;
}
