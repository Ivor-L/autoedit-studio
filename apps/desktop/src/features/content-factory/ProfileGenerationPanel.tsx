import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/ui";
import { api } from "../../lib/api";
import { openExternal, ErrorNote } from "./FactoryParts";
import { generateProfile, observeProfileGeneration, profileGenerationJob, useProfileScope } from "./profileStore";
import { scopeIsCurrent } from "./profileScope";
import { useProfileGenerationText } from "./profileGenerationText";
import { useFactoryText } from "./text";
import { profileEnhancement, type CreatorProfile } from "./profiles";

/** Older server results predate the generation receipt; sourced output is still a result. */
export function hasLegacyProfileResult(profile: CreatorProfile): boolean {
  const entries = [profile.positioning.identity, profile.positioning.differentiation, profile.positioning.audience,
    ...(profile.audiencePains ?? []), ...(profile.audienceInterests ?? []), ...(profile.compliance ?? []),
    ...(profile.style?.openings ?? []), ...(profile.style?.signatures ?? []), profile.style?.rhythm,
    ...Object.values(profile.platformNotes ?? {})];
  return entries.some(entry => entry?.text.trim() && entry.source !== "user")
    || Object.values(profile.generatedFields ?? {}).some(values => values?.length) || profile.memory.length > 0;
}

/** Presentation only: app-owned GET observation continues without manual status controls. */
export function ProfileGenerationPanel({ profile, compact = false }: { profile: CreatorProfile; compact?: boolean }) {
  const tx = useProfileGenerationText(), common = useFactoryText(), scope = useProfileScope();
  const [error, setError] = useState<unknown>(null), [busy, setBusy] = useState(false);
  const generation = profile.generation, job = profileGenerationJob(profile.id);
  const mounted = useRef(true), lock = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    if (!generation?.jobId || job?.jobId === generation.jobId || compact && !["failed", "credits", "cancelled"].includes(generation.status)) return;
    const controller = new AbortController();
    void profileEnhancement.job(profile.id, generation.jobId, controller.signal).then(value => {
      if (mounted.current && scopeIsCurrent(scope)) return observeProfileGeneration(value);
    }).catch(value => { if (!controller.signal.aborted && mounted.current && scopeIsCurrent(scope)) setError(value); });
    return () => controller.abort();
    // Existing app observation owns polling; this read restores a terminal job's recovery fence.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compact, generation?.jobId, profile.id]);
  const run = async (mode: "resume" | "regenerate") => {
    if (lock.current || !scopeIsCurrent(scope)) return;
    lock.current = true; setBusy(true); setError(null);
    try { await generateProfile(profile.id, mode); }
    catch (value) { if (mounted.current && scopeIsCurrent(scope)) setError(value); }
    finally { lock.current = false; if (mounted.current) setBusy(false); }
  };
  const recharge = async () => {
    try { const account = await api.nexcutAccountStatus(); if (mounted.current && scopeIsCurrent(scope) && account.user?.id === scope.accountId) openExternal(account.rechargeUrl); }
    catch (value) { if (mounted.current && scopeIsCurrent(scope)) setError(value); }
  };
  const pending = busy || generation && ["queued", "processing"].includes(generation.status);
  const unresolved = job && Object.values(job.result.stages ?? {}).some(value => value && typeof value === "object" && ["uncertain", "processing"].includes(String((value as { status?: string }).status)));
  if (pending) return <section className={`cf-profile-generation is-loading${compact ? " is-compact" : ""}`} data-profile-generation={profile.id} data-profile-generation-loading role="status" aria-live="polite" aria-busy="true">
    <span className="cf-profile-generation-spinner" aria-hidden="true" /><span>{tx.loading}</span>
  </section>;
  if (generation?.status === "completed" || !generation && (compact || profile.portrait || hasLegacyProfileResult(profile))) return null;
  const failed = generation && ["credits", "failed", "cancelled", "uncertain"].includes(generation.status);
  return <section className={`cf-profile-generation${compact ? " is-compact" : ""}`} data-profile-generation={profile.id}>
    <p className="cf-profile-generation-message" role={failed ? "status" : undefined}>{unresolved ? tx.status.uncertain : generation ? tx.status[generation.status] : tx.noResult}</p>
    {generation?.error ? <p className="cf-profile-generation-error">{generation.error}</p> : null}
    <ErrorNote error={error} tx={common} />
    <div className="work-actions">
      {generation?.status === "credits" && <Button size="sm" data-action="recharge-profile" onClick={() => void recharge()}>{tx.recharge}</Button>}
      {(!generation?.jobId || job?.jobId === generation.jobId) && !unresolved && failed && <Button size="sm" data-action="retry-profile-generation" onClick={() => void run("resume")}>{tx.retry}</Button>}
      {!compact && !generation && <Button size="sm" data-action="regenerate-profile" onClick={() => void run("regenerate")}>{tx.generate}</Button>}
    </div>
  </section>;
}
