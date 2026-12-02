import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { Button, Input } from "../../components/ui";
import { submitIterationVideo } from "./iterationVideo";
import { profileScope, subscribeProfileScope } from "./profileScope";
import { useWorkText } from "./workText";
import "./work-workspace.css";

export function validIntakeVideo(file: File): boolean {
  return file.size > 0 && file.size <= 4 * 1024 ** 3
    && (file.type.startsWith("video/") || !file.type && /\.(mp4|mov|m4v|webm|mkv|avi)$/i.test(file.name));
}

/** File chooser and drop share the same iterationVideo admission/upload registry. */
export function LocalVideoIntake({ disabled = false, onComplete }: { disabled?: boolean; onComplete?: () => void }) {
  const tx = useWorkText(), id = useId();
  const scope = useSyncExternalStore(subscribeProfileScope, profileScope, profileScope);
  const input = useRef<HTMLInputElement>(null), locked = useRef(false), epoch = useRef(0), alive = useRef(false);
  const [busy, setBusy] = useState(false), [ratio, setRatio] = useState(0), [error, setError] = useState(false), [invalid, setInvalid] = useState(false), [dragging, setDragging] = useState(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; epoch.current++; }; }, []);
  useEffect(() => { epoch.current++; setError(false); setInvalid(false); setDragging(false); }, [scope.epoch]);
  const canChoose = !disabled && !busy && Boolean(scope.accountId && scope.profileId);
  const submit = async (files: File[]) => {
    if (!canChoose || locked.current) return;
    if (files.length !== 1 || !validIntakeVideo(files[0])) { setInvalid(true); setError(false); return; }
    locked.current = true; setBusy(true); setRatio(0); setError(false); setInvalid(false);
    const at = epoch.current;
    const current = () => alive.current && at === epoch.current;
    try {
      await submitIterationVideo(files[0], value => { if (current()) setRatio(Math.max(0, Math.min(1, value))); });
      if (current()) onComplete?.();
    } catch (value) { if (current() && !(value instanceof DOMException && value.name === "AbortError")) setError(true); }
    finally {
      locked.current = false;
      if (alive.current) { setBusy(false); if (input.current) input.current.value = ""; }
    }
  };
  return <section className={`work-video-intake ${dragging ? "is-dragging" : ""}`} aria-label={tx.videoIntake} aria-busy={busy}
    data-local-video-intake onDragOver={event => { event.preventDefault(); if (canChoose) setDragging(true); }}
    onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false); }}
    onDrop={event => { event.preventDefault(); setDragging(false); void submit([...event.dataTransfer.files]); }}>
    <div><strong>{tx.videoIntake}</strong><p id={`${id}-hint`}>{tx.videoDropHint}</p></div>
    <Input className="work-video-intake-file" id={id} ref={input} type="file" accept="video/*,.mkv,.avi" aria-label={tx.upload} aria-describedby={`${id}-hint`}
      disabled={!canChoose} onChange={event => void submit([...(event.currentTarget.files ?? [])])} />
    <Button data-action="intake-select-video" disabled={!canChoose} onClick={() => input.current?.click()}>{busy ? tx.uploadingVideo : tx.upload}</Button>
    {busy ? <progress aria-label={tx.uploadingVideo} max={1} value={ratio} /> : null}
    {!scope.accountId || !scope.profileId ? <small>{tx.videoNeedsProfile}</small> : null}
    {invalid ? <p role="alert">{tx.invalidVideo}</p> : null}
    {error ? <p role="alert">{tx.videoUploadFailed}</p> : null}
  </section>;
}
