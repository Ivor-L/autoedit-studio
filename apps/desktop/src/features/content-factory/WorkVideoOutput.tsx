import { useTranslation } from "react-i18next";
import { GenerationOverlay } from "../../components/ui";
import { creatorError } from "../creator/errors";
import type { FactoryText } from "./text";
import { useWorkEditorText } from "./workEditorText";
import "./work-video-output.css";

/** The step workspace keeps the existing generation/decode lifecycle in its output plate. */
export function WorkVideoOutput({ seed, pending, mediaSrc, poster, label, failure, tx }: {
  seed: string; pending: boolean; mediaSrc?: string | null; poster?: string | null;
  label: string; failure?: string | null; tx: FactoryText;
}) {
  const text = useWorkEditorText(), { i18n } = useTranslation();
  const video = pending || failure ? undefined : mediaSrc || undefined;
  if (!pending && !failure && !video) return <p className="work-output-empty">{text.noOutput}</p>;
  return <div className="work-video-output">
    <GenerationOverlay seed={seed} pending={pending} mediaSrc={video} label={video ? tx.loadingVideo : label}
      failure={failure ? creatorError(failure, i18n.language).summary : undefined} failureLabel={tx.videoLoadFailed}>
      {video ? <video key={video} controls playsInline preload="auto" src={video} poster={poster || undefined} /> : null}
    </GenerationOverlay>
  </div>;
}
