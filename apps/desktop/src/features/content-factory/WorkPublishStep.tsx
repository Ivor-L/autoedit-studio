import { useState } from "react";
import { confirmStyleFinal } from "./styleFinal";
import { profileScope } from "./profileScope";
import { Button, Field, Input } from "../../components/ui";
import { PublishCopyView } from "./ProjectAgent.tsx";
import { newId, patchProject, type ContentProject, type WorkPublishRecord } from "./store";
import { recordWorkStep } from "./WorkModel";
import { useWorkText } from "./workText";
import { AnalyticsWorkspace } from "./AnalyticsWorkspace";
import { useProfileScope } from "./profileStore";
import { syncPublicationRecords } from "./reviewActions";
import { WorkReviewAction } from "./WorkReviewAction";
import type { ContentReview } from "./publishAnalytics";

/** Parent analytics integration can supply an authoritative save handler without a second data flow. */
export interface WorkPublishStepProps { project: ContentProject; onRecord?: (record: WorkPublishRecord) => void | Promise<void>; onPackaging?: () => void }
export function validPublicationUrl(value: string): boolean {
  if (!value.trim()) return true;
  try { const url = new URL(value); return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password; } catch { return false; }
}
export function WorkPublishStep({ project, onRecord, onPackaging }: WorkPublishStepProps) {
  const scope = useProfileScope();
  const [review, setReview] = useState<ContentReview | null>(null);
  return scope.profileId && !onRecord ? <div className="work-publish-step">{project.publishCopy && <PublishCopyView value={project.publishCopy} projectId={project.id} />}
    <AnalyticsWorkspace key={`${scope.accountId}:${scope.profileId}:${project.id}`} project={project} profileId={scope.profileId} onRecords={records => syncPublicationRecords(project.id, records)} onAction={(_action, value) => setReview(value)} />
    {review && <WorkReviewAction key={review.id} project={project} review={review} onPackaging={() => onPackaging?.()} onClose={() => setReview(null)} />}
  </div> : <LegacyWorkPublishStep project={project} onRecord={onRecord} />;
}
function LegacyWorkPublishStep({ project, onRecord }: WorkPublishStepProps) {
  const tx = useWorkText();
  const [platform, setPlatform] = useState(project.publishCopy?.platforms[0]?.platform ?? ""), [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState(false);
  const record = async () => {
    if (busy || !platform.trim() || !validPublicationUrl(url)) return;
    setBusy(true); setError(false);
    const row: WorkPublishRecord = { id: newId("publication"), platform: platform.trim(), ...(url.trim() ? { url: url.trim() } : {}), publishedAt: new Date().toISOString(), title: project.title };
    try {
      if (onRecord) await onRecord(row);
      else patchProject(project.id, { publishRecords: [...(project.publishRecords ?? []), row].slice(-100) });
      recordWorkStep(project.id, "publish", "done", row.platform, row.url);
      const owner = profileScope().accountId || project.accountId || project.artifactAccountId || project.calendarAccountId;
      if (owner) confirmStyleFinal(project.id, "published", row.id, owner);
      setUrl("");
    } catch { setError(true); }
    finally { setBusy(false); }
  };
  return <div className="work-publish-step">
    {project.publishCopy ? <PublishCopyView value={project.publishCopy} projectId={project.id} /> : null}
    <h3>{tx.published}</h3>
    <Field label={tx.platform}><Input value={platform} maxLength={40} onChange={event => setPlatform(event.currentTarget.value)} /></Field>
    <Field label={tx.link}><Input type="url" value={url} aria-invalid={!validPublicationUrl(url)} onChange={event => setUrl(event.currentTarget.value)} /></Field>
    <Button variant="primary" data-action="work-mark-published" disabled={busy || !platform.trim() || !validPublicationUrl(url)} onClick={() => void record()}>{tx.record}</Button>
    {error ? <p role="alert">{tx.error}</p> : null}
    <ul>{project.publishRecords?.map(row => <li key={row.id}><strong>{row.platform}</strong> · {new Date(row.publishedAt).toLocaleDateString()}<p>{row.url}</p></li>)}</ul>
  </div>;
}
