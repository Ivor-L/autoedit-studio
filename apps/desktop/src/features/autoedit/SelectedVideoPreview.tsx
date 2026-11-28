import { useEffect, useState } from "react";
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

function VideoFrame({ url, tx }: { url: string; tx: AutoeditText }) {
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  return <div className="autoedit-selected-preview" data-video-preview={status}>
    <video src={url} muted playsInline preload="auto" aria-label={tx.previewLabel}
      hidden={status === "failed"} onLoadedData={() => setStatus("ready")} onError={() => setStatus("failed")} />
    {status !== "ready" ? <div className="autoedit-preview-note" role="status">
      {status === "failed" ? <GlyphBadges names={["video"]} /> : null}
      <span>{status === "failed" ? tx.previewUnavailable : tx.previewLoading}</span>
    </div> : null}
  </div>;
}
