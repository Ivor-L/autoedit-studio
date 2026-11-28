import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/ui";
import type { JobSummary } from "../autoedit/engine";
import { ACCOUNT_EVENT } from "../autoedit/AutoeditAccount";
import { openProject } from "../content-factory/flows";
import { useFactory, factoryAcknowledged } from "../content-factory/store";
import { artifactWork, artifactSourceKey, saveWorkArtifact, type ArtifactScope, type WorkArtifact } from "./workArtifacts";
import { useCreatorAccount } from "./useCreatorAccount";
import { CreatorError } from "./CreatorError";
import { CREATOR_SHELL } from "./shell";

/** Explicitly attach an existing local edit task; never generate or submit it again. */
export function EditJobWorkAction({ job }: { job: JobSummary }) {
  const accountId = useCreatorAccount();
  return CREATOR_SHELL && accountId ? <Action key={`${accountId}:${job.id}`} accountId={accountId} job={job} /> : null;
}
function Action({ accountId, job }: { accountId: string; job: JobSummary }) {
  const { i18n } = useTranslation(), zh = i18n.language.startsWith("zh");
  useFactory();
  const scope: ArtifactScope = { accountId, source: "edit-page" };
  const artifact: WorkArtifact = { kind: "edit", title: job.title || job.id, jobId: job.id, sourceMessageId: `edit:${job.id}`, index: 0 };
  const linked = artifactWork(scope, artifact);
  const saved = linked && factoryAcknowledged(linked.id, artifactSourceKey(scope, artifact)) ? linked : null;
  const [busy, setBusy] = useState(false), [error, setError] = useState<unknown>(null);
  const epoch = useRef(0), locked = useRef(false);
  useEffect(() => { const invalidate = () => { epoch.current++; }; window.addEventListener(ACCOUNT_EVENT, invalidate);
    return () => { invalidate(); window.removeEventListener(ACCOUNT_EVENT, invalidate); }; }, []);
  const save = async () => {
    if (locked.current) return;
    if (saved) { openProject(saved.id); return; }
    locked.current = true; setBusy(true); setError(null);
    const at = epoch.current, current = () => at === epoch.current;
    try { await saveWorkArtifact(scope, artifact, current); }
    catch (failure) { if (current()) setError(failure); }
    finally { locked.current = false; if (current()) setBusy(false); }
  };
  return <div className="work-artifact-actions"><Button size="sm" disabled={busy} data-action="save-edit-work" onClick={() => void save()}>{busy ? (zh ? "正在保存…" : "Saving…") : saved ? (zh ? "打开作品" : "Open Work") : (zh ? "存为作品" : "Save to Work")}</Button><CreatorError error={error} /></div>;
}
