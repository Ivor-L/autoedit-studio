import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/ui";
import { quoteRecording, transcribeWorkRecording, type RecordingQuote } from "./recordingTranscription";
import { profileScope, scopeIsCurrent } from "./profileScope";
import type { ContentProject } from "./store";
import { activeCreatorProfile, saveProfile } from "./profileStore";
import { profileInput } from "./profiles";

export function RecordingTranscriptionCard({ project, accountId }: { project: ContentProject; accountId: string | null }) {
  const { i18n } = useTranslation(), zh = i18n.language.startsWith("zh"), recording = project.recordedVideo;
  const [quote, setQuote] = useState<RecordingQuote | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [quoteRevision, setQuoteRevision] = useState(0), [quoting, setQuoting] = useState(false);
  const lock = useRef(false), alive = useRef(true);
  useEffect(() => {
    alive.current = true; setQuote(null); setError("");
    const controller = new AbortController(), scope = profileScope();
    setQuoting(Boolean(recording && accountId === recording.accountId));
    if (recording && accountId === recording.accountId) void quoteRecording(recording.upload, controller.signal)
      .then(value => { if (!controller.signal.aborted && scopeIsCurrent(scope)) setQuote(value); })
      .catch(value => { if (!controller.signal.aborted && scopeIsCurrent(scope)) setError(value instanceof Error ? value.message : String(value)); })
      .finally(() => { if (!controller.signal.aborted) setQuoting(false); });
    return () => { alive.current = false; controller.abort(); };
  }, [recording?.upload, recording?.accountId, accountId, quoteRevision]);
  const submit = async () => {
    if (!accountId || !quote || !quote.sufficient || quoting || lock.current) return;
    lock.current = true; setBusy(true); setError(""); const scope = profileScope(), current = () => alive.current && scopeIsCurrent(scope);
    try { await transcribeWorkRecording(project.id, accountId, current); }
    catch (value) { if (current()) setError(value instanceof Error ? value.message : String(value)); }
    finally { lock.current = false; if (current()) setBusy(false); }
  };
  const saveRate = async () => {
    const profile = activeCreatorProfile(), rate = recording?.measuredCharsPerSecond;
    if (!profile || profile.id !== project.profileId || !rate || lock.current) return;
    lock.current = true; setBusy(true); setError(""); const scope = profileScope();
    try { const input = profileInput(profile); input.defaults.charsPerSecond = rate; await saveProfile(input, profile); }
    catch (value) { if (scopeIsCurrent(scope)) setError(value instanceof Error ? value.message : String(value)); }
    finally { lock.current = false; if (scopeIsCurrent(scope)) setBusy(false); }
  };
  const active = ["queued", "running"].includes(recording?.transcriptionStatus ?? "");
  return recording ? <section className="work-consent-card" data-recording-transcription>
    <p>{zh ? "只转写原片，不剪辑。真实转写将回填文案并保留本人来源；你中途的修改不会被覆盖。" : "Transcribe the recording without editing. Real ASR text keeps its provenance; concurrent manual edits are preserved."}</p>
    {quote && <small>{Math.round(quote.durationSeconds)}s · {quote.execution === "local" ? (zh ? "本机转写" : "Local ASR") : "Qwen ASR"} · {quote.credits} {zh ? "积分" : "credits"}</small>}
    <Button data-action="transcribe-recording" disabled={busy || quoting || active || recording.transcriptImported || !quote || !quote.sufficient} onClick={() => void submit()}>{recording.transcriptImported ? (zh ? "转写已回填" : "Transcript imported") : active ? (zh ? "转写中…" : "Transcribing…") : (zh ? "确认仅转写" : "Confirm transcription only")}</Button>
    {!recording.transcriptImported && !active && accountId === recording.accountId && <Button data-action="refresh-recording-quote" disabled={busy || quoting} onClick={() => setQuoteRevision(value => value + 1)}>{zh ? "刷新转写报价" : "Refresh transcription quote"}</Button>}
    {recording.measuredCharsPerSecond && <p>{zh ? "本条实测语速（含停顿）" : "Measured speaking rate (including pauses)"}: {recording.measuredCharsPerSecond} {zh ? "字/秒" : "chars/s"}
      {project.profileId && <Button disabled={busy} data-action="confirm-speaking-rate" onClick={() => void saveRate()}>{zh ? "确认作为本人写稿语速" : "Confirm as my writing rate"}</Button>}</p>}
    {recording.transcriptionStatus === "needs_confirmation" && <p role="status">{zh ? "已有任务结果待核对；不会自动重提或重复扣费。" : "An admitted result needs reconciliation; it will not be resubmitted or charged again."}</p>}
    {(error || recording.transcriptionStatus === "failed") && <p role="alert">{error || (zh ? "转写失败，原视频和文案已保留。重试会查询原操作，不会重复提交。" : "Transcription failed; the recording and script are kept. Retry observes the original operation.")}</p>}
  </section> : null;
}
