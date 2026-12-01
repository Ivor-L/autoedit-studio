import { useEffect, useRef, useState } from "react";
import { Badge, Button } from "../../components/ui";
import { api } from "../../lib/api";
import { openExternal, ErrorNote } from "./FactoryParts";
import { adoptEnhancementStyle, enhancementAdoptionState, ownedEnhancementSamples } from "./enhancementStyle";
import { generateProfile, loadProfiles, observeProfileGeneration, profileGenerationJob } from "./profileStore";
import { useProfileScope } from "./profileStore";
import { scopeIsCurrent } from "./profileScope";
import { useProfileGenerationText } from "./profileGenerationText";
import { useFactoryText } from "./text";
import { profileEnhancement, type CreatorProfile } from "./profiles";

export function ProfileGenerationPanel({ profile, compact = false }: { profile: CreatorProfile; compact?: boolean }) {
  const tx = useProfileGenerationText(), common = useFactoryText(), scope = useProfileScope();
  const [error, setError] = useState<unknown>(null), [busy, setBusy] = useState(false), [adopted, setAdopted] = useState(false);
  const generation = profile.generation, job = profileGenerationJob(profile.id);
  const mounted = useRef(true), lock = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    if (compact || !generation?.jobId || job) return;
    const controller = new AbortController();
    void profileEnhancement.job(profile.id, generation.jobId, controller.signal).then(value => { if (mounted.current && scopeIsCurrent(scope)) return observeProfileGeneration(value); }).catch(value => { if (!controller.signal.aborted && mounted.current) setError(value); });
    return () => controller.abort();
  }, [compact, generation?.jobId, profile.id]);
  const refresh = async () => {
    try { if (generation?.jobId) await observeProfileGeneration(await profileEnhancement.job(profile.id, generation.jobId)); else await loadProfiles(true); } catch (value) { if (mounted.current) setError(value); }
  };
  const run = async (mode: "resume" | "regenerate") => { if (lock.current) return; lock.current = true; setBusy(true); setError(null); try { await generateProfile(profile.id, mode); } catch (value) { if (mounted.current && scopeIsCurrent(scope)) setError(value); } finally { lock.current = false; if (mounted.current) setBusy(false); } };
  const recharge = async () => { try { const account = await api.nexcutAccountStatus(); if (mounted.current && scopeIsCurrent(scope) && account.user?.id === scope.accountId) openExternal(account.rechargeUrl); } catch (value) { if (mounted.current) setError(value); } };
  let samples = false; if (job) { try { samples = ownedEnhancementSamples(profile, job).length > 0; } catch { /* Unverified samples cannot be adopted. */ } }
  const adoption = job ? enhancementAdoptionState(job.jobId) : "idle";
  const pending = generation && ["queued", "processing"].includes(generation.status);
  const unresolved = job && Object.values(job.result.stages ?? {}).some(value => value && typeof value === "object" && ["uncertain", "processing"].includes(String((value as { status?: string }).status)));
  return <section className={`cf-profile-generation ${compact ? "is-compact" : ""}`} data-profile-generation={profile.id}>
    {generation && <Badge tone={generation.status === "credits" || generation.status === "failed" ? "warning" : "neutral"}>{tx.status[generation.status]}</Badge>}
    {!compact && job && <ol className="cf-profile-generation-stages">{Object.entries(tx.stages).map(([name, title]) => {
      const stages = Object.entries(job.result.stages ?? {}).filter(([id]) => id === name || id.startsWith(name + "_"));
      if ((name === "homepage" || name === "asr") && !Object.keys(profile.homepageLinks).length) return null;
      return <li key={name} data-stage={name} data-state={stages.length && stages.every(([, value]) => (value as { status?: string }).status === "completed") ? "completed" : "pending"}>{title}</li>;
    })}</ol>}
    <ErrorNote error={error} tx={common} />
    <div className="work-actions">
      {generation?.status === "credits" && <Button size="sm" data-action="recharge-profile" onClick={() => void recharge()}>{tx.recharge}</Button>}
      {!pending && !unresolved && generation && ["credits", "failed", "cancelled", "uncertain"].includes(generation.status) && <Button size="sm" data-action="retry-profile-generation" disabled={busy} onClick={() => void run("resume")}>{tx.retry}</Button>}
      {!compact && !pending && !unresolved && generation?.status !== "uncertain" && <Button size="sm" data-action="regenerate-profile" disabled={busy} onClick={() => void run("regenerate")}>{tx.regenerate}</Button>}
      {!compact && (pending || unresolved) && <Button size="sm" data-action="refresh-profile-generation" onClick={() => void refresh()}>{tx.observe}</Button>}
      {!compact && samples && scope.profileId === profile.id && <Button size="sm" data-action="adopt-homepage-style" disabled={busy || adopted || adoption !== "idle"} onClick={() => { if (!job) return; setBusy(true); void adoptEnhancementStyle(profile, job, () => mounted.current && scopeIsCurrent(scope)).then(() => { if (mounted.current) setAdopted(true); }).catch(value => { if (mounted.current) setError(value); }).finally(() => { if (mounted.current) setBusy(false); }); }}>{adopted || adoption !== "idle" ? tx.styleSubmitted : tx.homepageStyle}</Button>}
    </div>
  </section>;
}
