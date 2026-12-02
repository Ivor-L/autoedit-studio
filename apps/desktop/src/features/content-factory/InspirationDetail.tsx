// The same evidence-backed inspector is used by the library and read-only source dialogs.
import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "../../components/ui";
import { SourceMeta } from "./SourceMeta";
import type { Inspiration } from "./cloud";
import { inspirationSource } from "./contentModel";
import { ConfirmDelete, openExternal } from "./FactoryParts";
import { useIdeaMedia } from "./ideaMedia";
import { BreakdownInspector } from "./BreakdownInspector";
import { useIterationText } from "./iterationText";
import type { FactoryText } from "./text";
import { topicFromBreakdown, usableBreakdown } from "./breakdown";
import { belongsToProfile } from "./profileScope";
import { useProfileScope } from "./profileStore";
export function breakdownLines(value: unknown): string[] { return Array.isArray(value) ? value.filter((line): line is string => typeof line === "string" && !!line.trim() && !/^(\s*#[^#\s]+(\[[^\]]*\])?#?\s*)+$/.test(line)).map(line => line.trim()) : []; }
export function InspirationDetail({ item, tx, hasProject, onBack, onUse, onDelete, readOnly = false, onChanged, onSaved }: {
  item: Inspiration; tx: FactoryText; hasProject: boolean; onBack: () => void; onUse?: () => void; onDelete?: () => void;
  readOnly?: boolean; onChanged?: (item: Inspiration) => void; onSaved?: (item: Inspiration) => void;
}) {
  const root = useRef<HTMLDivElement>(null), video = useRef<HTMLVideoElement>(null), it = useIterationText();
  const [value, setValue] = useState(item);
  useLayoutEffect(() => { setValue(item); }, [item]);
  useLayoutEffect(() => { const scroll = root.current?.closest<HTMLElement>(".route-scroll"); if (scroll) scroll.scrollTop = 0; }, [item.id]);
  const media = useIdeaMedia(value, true), manual = inspirationSource(value) === "manual";
  const scope = useProfileScope();
  const canChoose = belongsToProfile(value, scope) && usableBreakdown(value) && value.breakdown.profileId === scope.profileId
    && value.breakdown.topics.some((_, index) => { try { topicFromBreakdown(value, index); return true; } catch { return false; } });
  const chooseTopic = () => {
    const choices = root.current?.querySelector<HTMLElement>("[data-breakdown-topic-choices]");
    choices?.scrollIntoView({ block: "center", behavior: "smooth" });
    choices?.focus({ preventScroll: true });
  };
  const isVideo = value.mediaType === "video" || !!media.video;
  return <div ref={root} className="cf-idea-detail" data-idea-detail={value.id}>
    <div className="cf-project-head cf-idea-detail-toolbar"><Button data-action="idea-back" onClick={onBack}>{tx.back}</Button>
      {value.sourceUrl ? <Button size="sm" onClick={() => openExternal(value.sourceUrl)}>{tx.openSource}</Button> : null}
      {!readOnly && onDelete ? <ConfirmDelete tx={tx} onConfirm={onDelete} /> : null}
      {!readOnly && belongsToProfile(value, scope) && ((onUse && (manual || hasProject)) || (!manual && canChoose)) ? <Button variant="primary" data-action="use-idea" aria-label={!manual && !hasProject ? `${it.start}: ${it.chooseTopic}` : undefined} onClick={manual || hasProject ? onUse : chooseTopic}>{hasProject ? tx.openIdeaProject : manual ? tx.useIdea : it.start}</Button> : null}
    </div>
    <div className="cf-idea-detail-body"><aside className="cf-idea-detail-media">
      {isVideo && media.video ? <video ref={video} className="cf-step-video" src={media.video} poster={media.cover ?? undefined} controls playsInline preload="metadata" onMouseEnter={() => void video.current?.play().catch(() => {})} onMouseLeave={() => video.current?.pause()} onError={() => media.onError("video", media.video)} />
        : (value.mediaUrls?.length ? value.mediaUrls : media.cover ? [media.cover] : []).map((url, i) => {
          const src = i === 0 ? media.cover ?? url : url;
          return <img key={i} className="cf-step-video" src={src} alt="" loading="lazy" onError={i === 0 ? () => media.onError("cover", src) : undefined} />;
        })}
      <SourceMeta item={value} tx={tx} />
    </aside><div className="cf-idea-detail-text"><h2>{value.title || tx.untitled}</h2>
      {!manual ? <BreakdownInspector item={value} readOnly={readOnly} onSeek={seconds => { if (video.current) { video.current.currentTime = seconds; video.current.focus(); } }} onChanged={next => { setValue(next); onChanged?.(next); }} onSaved={onSaved} /> : null}
      <details open={manual}><summary>{it.raw}</summary>{value.transcript ? <><h3>{tx.ideaTranscript}</h3><p className="cf-idea-copy">{value.transcript}</p></> : null}{value.body ? <p className="cf-idea-copy">{value.body}</p> : null}</details>
    </div></div>
  </div>;
}
