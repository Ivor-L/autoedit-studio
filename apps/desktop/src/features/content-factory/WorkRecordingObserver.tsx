import { useEffect } from "react";
import { useCreatorAccount } from "../creator/useCreatorAccount";
import { observeWorkRecording } from "./recordingTranscription";
import type { ContentProject } from "./store";

/** Always mounted on the Work, even while the user reviews its script or cover. */
export function WorkRecordingObserver({ project }: { project: ContentProject }) {
  const accountId = useCreatorAccount(), recording = project.recordedVideo;
  useEffect(() => {
    const jobId = recording?.transcriptJobId;
    if (!jobId || recording.transcriptImported || !accountId || accountId !== recording.accountId) return;
    if (["failed", "needs_confirmation"].includes(recording.transcriptionStatus ?? "")) return;
    let alive = true, reading = false, attempts = 0, terminal = false;
    const read = async () => {
      if (!alive || reading || terminal || attempts++ > 450) return;
      reading = true;
      try { const result = await observeWorkRecording(project.id, jobId, () => alive); terminal = Boolean(result && ["completed", "failed", "needs_confirmation"].includes(result.status)); } catch (error) { if (alive) console.warn("[nexcut] recording observation failed", error instanceof Error ? error.message : "unknown failure"); }
      finally { reading = false; }
    };
    void read(); const timer = setInterval(() => void read(), 4000);
    return () => { alive = false; clearInterval(timer); };
  }, [project.id, recording?.transcriptJobId, recording?.transcriptImported, recording?.accountId, recording?.transcriptionStatus, accountId]);
  return null;
}
