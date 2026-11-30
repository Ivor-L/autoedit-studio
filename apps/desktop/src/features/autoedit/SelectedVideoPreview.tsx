import { useEffect, useRef, useState } from "react";
import { GlyphBadges } from "./Glyphs";
import type { AutoeditText } from "./text";

/** Local-only still frame: never upload or play the selected media. */
export function SelectedVideoPreview({ file, tx }: { file: File; tx: AutoeditText }) {
  const [source, setSource] = useState<{ file: File; url: string } | null>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSource({ file, url });
    return () => URL.revokeObjectURL(url);
  }, [file]);
  // Do not paint the old video's frame while a replacement's effect is pending.
  return source?.file === file ? <VideoFrame key={source.url} url={source.url} tx={tx} />
    : <div className="autoedit-selected-preview" role="status">{tx.previewLoading}</div>;
}

// Only near-uniform black is skipped, not dim footage or frames with highlights.
function nearlyBlack(video: HTMLVideoElement, context: CanvasRenderingContext2D) {
  context.drawImage(video, 0, 0, 32, 18);
  const pixels = context.getImageData(0, 0, 32, 18).data;
  let total = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (Math.max(pixels[i], pixels[i + 1], pixels[i + 2]) > 12) return false;
    total += pixels[i] + pixels[i + 1] + pixels[i + 2];
  }
  return total <= 32 * 18 * 3 * 4;
}

function VideoFrame({ url, tx }: { url: string; tx: AutoeditText }) {
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current!;
    let settled = false, started = false;
    let targets: number[] = [];
    const canvas = document.createElement("canvas");
    canvas.width = 32; canvas.height = 18;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    const detach = () => {
      clearTimeout(deadline);
      video.removeEventListener("loadeddata", loaded);
      video.removeEventListener("seeked", seeked);
      video.removeEventListener("error", failed);
    };
    const release = () => {
      video.pause();
      video.removeAttribute("src");
      video.load(); // Abort pending reads/seeks, including on replacement/unmount.
    };
    const finish = (next: "ready" | "failed") => {
      if (settled) return;
      settled = true;
      detach();
      video.pause();
      if (next === "failed") release();
      setStatus(next);
    };
    const inspect = () => {
      if (settled) return;
      // Sampling is best-effort; a canvas limitation must not reject decoded media.
      let black = false;
      try { black = context !== null && nearlyBlack(video, context); } catch { /* Keep the real still. */ }
      const target = black ? targets.shift() : undefined;
      if (target === undefined) { finish("ready"); return; }
      try { video.currentTime = target; } catch { finish("failed"); }
    };
    function loaded() {
      if (settled || started || video.readyState < 2) return;
      started = true;
      if (Number.isFinite(video.duration) && video.duration > 0) {
        // At most three later samples, never beyond 3s or the final 20% of a short clip.
        targets = [Math.min(0.5, video.duration * 0.2), Math.min(1.5, video.duration * 0.5), Math.min(3, video.duration * 0.8)];
      }
      inspect();
    }
    function seeked() {
      // currentTime assignment is not decoding: only inspect after the seek completes
      // with HAVE_CURRENT_DATA. All-black valid clips retain the final real still.
      if (started && !video.seeking && video.readyState >= 2) inspect();
    }
    function failed() { finish("failed"); }
    const deadline = setTimeout(failed, 8000);
    video.addEventListener("loadeddata", loaded);
    video.addEventListener("seeked", seeked);
    video.addEventListener("error", failed);
    video.src = url;
    return () => { settled = true; detach(); release(); };
  }, [url]);
  return <div className="autoedit-selected-preview" data-video-preview={status}>
    <video ref={ref} muted playsInline preload="auto" aria-label={tx.previewLabel} hidden={status === "failed"} />
    {status !== "ready" ? <div className="autoedit-preview-note" role="status">
      {status === "failed" ? <GlyphBadges names={["video"]} /> : null}
      <span>{status === "failed" ? tx.previewUnavailable : tx.previewLoading}</span>
    </div> : null}
  </div>;
}
