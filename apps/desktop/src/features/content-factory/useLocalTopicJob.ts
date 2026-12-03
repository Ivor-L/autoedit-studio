import { useEffect, useRef, useState } from "react";
import { useAppStore } from "../../stores/app-store";
import { latestLocalTopicJob, startLocalTopics, subscribeLocalTopics, type LocalTopicJob, type LocalTopicKind, type LocalTopicRequest } from "./localTopics";
import { profileScope, subscribeProfileScope } from "./profileScope";

/** The latest local topic job for one kind/scope, plus a guarded start. */
export function useLocalTopicJob(accountId: string | null, kind: LocalTopicKind, scope = "", onCompleted?: (job: LocalTopicJob) => void) {
  const read = () => latestLocalTopicJob(accountId, kind, scope, profileScope().profileId);
  const [job, setJob] = useState<LocalTopicJob | null>(read);
  const [starting, setStarting] = useState(false), [error, setError] = useState<unknown>(null);
  const completed = useRef(onCompleted); completed.current = onCompleted;
  const seen = useRef(job?.status === "completed" ? job.id : null);
  useEffect(() => {
    const refresh = () => {
      const next = read();
      setJob(next);
      if (next?.status === "completed" && seen.current !== next.id) { seen.current = next.id; completed.current?.(next); }
    };
    refresh();
    const stop = subscribeLocalTopics(refresh), stopScope = subscribeProfileScope(refresh);
    return () => { stop(); stopScope(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountId, kind, scope]);
  const start = async (request: LocalTopicRequest) => {
    if (starting || job?.status === "running") return;
    setStarting(true); setError(null);
    try { setJob(await startLocalTopics(request)); }
    catch (err) { setError(err); }
    finally { setStarting(false); }
  };
  const openSession = () => { if (job) void useAppStore.getState().selectSession(job.sessionId, { presentation: "chat" }); };
  return { job, running: starting || job?.status === "running", starting, error: error ?? (job?.status === "failed" ? job.error ?? null : null), start, openSession };
}
