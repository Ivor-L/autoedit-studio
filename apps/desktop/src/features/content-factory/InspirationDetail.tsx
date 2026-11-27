// One idea, opened from the idea list: the full title, the video (or the note's pictures), the
// copy (spoken transcript and the post text) and the breakdown. Nothing is created until
// 选用这个灵感, which starts (or opens) the idea's project.
import { useLayoutEffect, useRef } from "react";
import { SourceMeta } from "./SourceMeta";
import { Button } from "../../components/ui";
import { IconChevronLeft, IconExternal, IconPencil } from "../../components/icons";
import type { Inspiration } from "./cloud";
import { inspirationSource } from "./contentModel";
import { ConfirmDelete, openExternal } from "./FactoryParts";
import { useIdeaMedia } from "./ideaMedia";
import type { FactoryText } from "./text";
import { SourceTranscriptionConsent } from "./SourceTranscriptionConsent";
import { transcriptStateLabel } from "./localTranscription";

const HASHTAGS_ONLY = /^(\s*#[^#\s]+(\[[^\]]*\])?#?\s*)+$/;

/** Breakdown lists without the hashtag-only lines the rule-based analysis sometimes yields. */
export function breakdownLines(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((line): line is string => typeof line === "string")
    .map((line) => line.replace(/#[^#\s]+\[话题\]#/g, "").trim())
    .filter((line) => line && !HASHTAGS_ONLY.test(line));
}

export function InspirationDetail({ item, tx, hasProject, onBack, onUse, onDelete, readOnly = false }: {
  item: Inspiration;
  tx: FactoryText;
  hasProject: boolean;
  onBack: () => void;
  onUse?: () => void;
  onDelete?: () => void;
  readOnly?: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const scroll = root.current?.closest<HTMLElement>(".route-scroll");
    if (scroll) scroll.scrollTop = 0;
  }, [item.id]);
  const media = useIdeaMedia(item, true);
  const isVideo = item.mediaType === "video" || Boolean(item.videoUrl) || (!item.mediaType && Boolean(media.video));
  const pictures = isVideo ? [] : (item.mediaUrls ?? []).filter(Boolean);
  const meta = [item.platform, item.author, item.publishedAt ? item.publishedAt.slice(0, 10) : null].filter(Boolean).join(" · ");
  const transcript = item.transcript?.trim() ?? "";
  const body = item.body?.trim() ?? "";
  const cloudSpeech = item.transcriptExecution === "cloud" || (item.transcriptExecution !== "local" && typeof item.transcriptCloudAuthorization === "boolean");
  const speechState = transcriptStateLabel(item.transcriptStatus);
  const analysis = item.analysis ?? {};
  const sections = (["structure", "learnable", "dependencies"] as const)
    .map((key) => ({ key, lines: breakdownLines(analysis[key]) }))
    .filter((section) => section.lines.length);
  const hook = typeof analysis.hook === "string" && analysis.hook.trim() !== item.title.trim() ? analysis.hook.trim() : "";
  return (
    <div ref={root} className="cf-idea-detail" data-idea-detail={item.id}>
      <div className="cf-project-head cf-idea-detail-toolbar">
        <Button aria-label={tx.back} data-action="idea-back" onClick={onBack}>
          <IconChevronLeft size={16} aria-hidden /> {tx.back}
        </Button>
        <span className="autoedit-chip">{tx.sources[inspirationSource(item)]}</span>
        {meta ? <span className="cf-meta">{meta}</span> : null}
        <div className="cf-style-detail-actions">
          {item.sourceUrl ? (
            <button type="button" className="autoedit-act" onClick={() => openExternal(item.sourceUrl)}>
              <IconExternal size={14} aria-hidden /> {tx.openSource}
            </button>
          ) : null}
          {!readOnly && onDelete ? <ConfirmDelete tx={tx} onConfirm={onDelete} /> : null}
        </div>
      </div>
      <div className="cf-idea-detail-body">
        <aside className="cf-idea-detail-media">
          {isVideo && media.video ? (
            <video className="cf-step-video" src={media.video} onError={() => media.onError("video", media.video)} poster={media.cover ?? undefined} controls playsInline preload="metadata" />
          ) : pictures.length ? (
            <div className="cf-idea-pictures">
              {pictures.map((url, index) => <img key={`${index}-${url}`} src={index === 0 && media.cover ? media.cover : url} onError={() => { if (index === 0) media.onError("cover", media.cover); }} alt="" loading="lazy" />)}
            </div>
          ) : media.cover ? (
            <img className="cf-step-video" src={media.cover} onError={() => media.onError("cover", media.cover)} alt="" />
          ) : null}
          <SourceMeta item={item} tx={tx} />
          {!readOnly && onUse ? <Button variant="primary" className="cf-make-btn" data-action="use-idea" onClick={onUse}>
            <IconPencil size={14} aria-hidden /> {hasProject ? tx.openIdeaProject : tx.useIdea}
          </Button> : null}
        </aside>
        <div className="cf-idea-detail-text">
          <h2 className="cf-idea-detail-title">{item.title || tx.untitled}</h2>
          <section className="cf-dna-card">
            <h3>{tx.ideaCopy}</h3>
            {isVideo ? (
              <>
                <h4 className="cf-dna-heading">{tx.ideaTranscript}</h4>
                {transcript ? <p className="cf-idea-copy">{transcript}</p> : <p className="dest-row-meta" data-transcript-state={speechState}>{speechState === "pending" ? (item.transcriptCloudAuthorization === false ? tx.cloudTranscriptOptional : cloudSpeech ? tx.cloudTranscriptPending : tx.localTranscriptPending) : speechState === "processing" ? (cloudSpeech ? tx.cloudTranscriptProcessing : tx.localTranscriptProcessing) : speechState === "failed" ? (cloudSpeech ? tx.cloudTranscriptFailed : tx.localTranscriptFailed) : tx.ideaNoTranscript}</p>}
                {!transcript && ["keyword", "creator", "link"].includes(item.sourceType) ? <SourceTranscriptionConsent item={item} tx={tx} readOnly={readOnly} /> : null}
              </>
            ) : null}
            {body ? (
              <>
                {isVideo ? <h4 className="cf-dna-heading">{tx.ideaBody}</h4> : null}
                <p className="cf-idea-copy">{body}</p>
              </>
            ) : null}
          </section>
          {hook || sections.length ? (
            <section className="cf-dna-card">
              <h3>{tx.ideaBreakdown}</h3>
              <div className="cf-dna-text">
                {hook ? <p className="cf-dna-lead"><strong>{tx.breakdown.hook}</strong>{hook}</p> : null}
                {sections.map((section) => (
                  <div key={section.key} className="cf-idea-breakdown">
                    <h4 className="cf-dna-heading">{tx.breakdown[section.key]}</h4>
                    {section.lines.map((line, index) => (
                      <p key={`${section.key}-${index}`} className="cf-dna-item"><span className="cf-dna-marker">{index + 1}</span><span>{line}</span></p>
                    ))}
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
