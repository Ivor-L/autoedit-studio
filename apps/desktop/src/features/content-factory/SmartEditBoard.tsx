import { useEffect, useRef, useState } from "react";
import { Badge, Button, Panel } from "../../components/ui";
import { ENGINE } from "../autoedit/engine";
import { engineFetch } from "../autoedit/engine-client";
import { useAutoeditText } from "../autoedit/text";
import { openCreatorNoticeTarget } from "../creator/jobRoutes";
import { currentFactory } from "./store";
import { scopeIsCurrent, type ProfileScope } from "./profileScope";
import { useIterationText } from "./iterationText";
import { useFactoryText } from "./text";
import { buildSmartEditBoard, type SmartEditBoardCard } from "./smartEditBoard.ts";
import { useProfileScope } from "./profileStore";

/** Cancellable, bounded, non-overlapping reads. Poll active edits only; stop on error, never replay a job. */
export function useSmartEditBoardJobs(scope: ProfileScope) {
  const [revision, refresh] = useState(0);
  const [result, setResult] = useState<{ scope: ProfileScope; jobs?: unknown; error?: boolean; loading?: boolean } | null>(null);
  useEffect(() => {
    if (!scope.accountId || !scope.profileId) return;
    const abort = new AbortController();
    let active = true;
    setResult(previous => ({ scope, jobs: previous?.scope === scope ? previous.jobs : undefined, loading: true }));
    let poll: number | undefined;
    const timer = window.setTimeout(() => {
      abort.abort();
      if (active && scopeIsCurrent(scope)) setResult({ scope, error: true });
    }, 15000);
    void (async () => {
      try {
        const response = await engineFetch(`${ENGINE}/api/jobs`, { signal: abort.signal });
        if (!response.ok) throw new Error("Jobs unavailable");
        const jobs: unknown = await response.json();
        if (!Array.isArray(jobs)) throw new Error("Invalid jobs");
        if (active && !abort.signal.aborted && scopeIsCurrent(scope)) {
          setResult({ scope, jobs });
          // Reuse the authoritative ownership/link projection; unknown or hidden jobs never keep a poll alive.
          if (buildSmartEditBoard(jobs, currentFactory().projects, scope, { filter: "all", search: "", archived: false })
            .some(job => job.status === "queued" || job.status === "running")) {
            poll = window.setTimeout(() => { if (active && scopeIsCurrent(scope)) refresh(value => value + 1); }, 4000);
          }
        }
      } catch {
        if (active && scopeIsCurrent(scope)) setResult({ scope, error: true });
      } finally { window.clearTimeout(timer); }
    })();
    return () => { active = false; abort.abort(); window.clearTimeout(timer); window.clearTimeout(poll); };
  }, [scope.accountId, scope.profileId, scope.epoch, revision]);
  const current = result && result.scope.epoch === scope.epoch && result.scope.accountId === scope.accountId && result.scope.profileId === scope.profileId ? result : null;
  return { jobs: current?.jobs, error: current?.error, loading: !!scope.accountId && !!scope.profileId && (!current || !!current.loading), reload: () => refresh(value => value + 1) };
}

export function SmartEditBoardError({ reload }: { reload: () => void }) {
  const tx = useAutoeditText(), common = useIterationText();
  return <div role="status" data-smart-edit-board-error><p className="iteration-status">{tx.engineDown}</p><Button size="sm" onClick={reload}>{common.retry}</Button></div>;
}

/** Reuses the existing exact-job detail route without writing a notice or starting a job. */
export function SmartEditBoard({ card }: { card: SmartEditBoardCard }) {
  const tx = useIterationText(), edit = useAutoeditText(), common = useFactoryText(), scope = useProfileScope();
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const open = () => {
    if (!alive.current || !scopeIsCurrent(scope) || scope.accountId !== card.accountId || scope.profileId !== card.profileId
      || currentFactory().projects.some(project => project.editJobId === card.jobId)) return;
    openCreatorNoticeTarget(card.accountId, card.key, { kind: "edit", jobId: card.jobId });
  };
  return <article data-smart-edit-card={card.jobId}><Panel className="iteration-topic">
    <div className="iteration-topic-meta"><Badge>{tx.smartEdit}</Badge><Badge tone={card.status === "failed" ? "error" : "neutral"}>{edit.status[card.status]}</Badge></div>
    <Button variant="ghost" className="iteration-topic-open" title={card.title || common.untitled} onClick={open}><span className="iteration-topic-title">{card.title || common.untitled}</span></Button>
  </Panel></article>;
}
