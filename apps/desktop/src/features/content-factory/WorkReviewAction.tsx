import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Field, Input, Select } from "../../components/ui";
import { createReviewWork, applyPillarSuggestion, stopReviewedPattern } from "./reviewActions";
import { reviewAction, type ContentReview } from "./publishAnalytics";
import type { ContentProject } from "./store";
import { WorkTemplateButton } from "./WorkTemplateButton";

export function WorkReviewAction({ project, review, onPackaging, onClose }: { project: ContentProject; review: ContentReview; onPackaging: () => void; onClose: () => void }) {
  const { i18n } = useTranslation(), zh = i18n.language.startsWith("zh");
  const action = review.conclusion ? reviewAction(review.conclusion) : "none";
  const [text, setText] = useState(action === "new-series" ? `${project.title} · ${zh ? "下一期" : "Next episode"}` : "");
  const [platform, setPlatform] = useState("小红书"), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const locked = useRef(false);
  const apply = async () => {
    if (locked.current) return;
    locked.current = true; setBusy(true); setError("");
    try {
      if (action === "new-series" || action === "platform") await createReviewWork(project.id, review, text || project.title, action === "platform" ? platform : undefined);
      if (action === "profile") await applyPillarSuggestion(project, review, text);
      if (action === "stop") await stopReviewedPattern(review);
      if (action === "packaging") onPackaging();
      onClose();
    } catch (value) { setError(value instanceof Error ? value.message : String(value)); }
    finally { locked.current = false; setBusy(false); }
  };
  return <section className="cf-review-result" data-review-action={action}>
    <p>{review.summary}</p>
    {review.conclusion === "scale" && <WorkTemplateButton projectId={project.id} review={review} />}
    {(action === "new-series" || action === "profile") && <Field label={action === "new-series" ? (zh ? "下一期选题" : "Next topic") : (zh ? "建议新增内容支柱（确认后生效）" : "Suggested pillar (applied on confirmation)")}><Input value={text} maxLength={200} onChange={event => setText(event.currentTarget.value)} /></Field>}
    {action === "platform" && <Select aria-label={zh ? "目标平台" : "Target platform"} value={platform} onChange={event => setPlatform(event.currentTarget.value)}>{["抖音", "小红书", "视频号", "B站"].map(value => <option key={value}>{value}</option>)}</Select>}
    {action === "packaging" && <p>{zh ? "在当前作品会话中生成标题、封面字和开头候选，不自动发布。" : "Generate title, cover text and opening candidates in this Work discussion; never auto-publish."}</p>}
    {action === "stop" && <p>{zh ? "确认后写入当前画像的避免记忆。" : "Confirm to save this pattern as a profile avoidance memory."}</p>}
    {error && <p role="alert">{error}</p>}
    <div className="work-actions"><Button disabled={busy || action === "none" || (action === "new-series" || action === "profile") && !text.trim() || action === "stop" && !review.memoryEligible} variant="primary" onClick={() => void apply()}>{zh ? "确认执行" : "Confirm action"}</Button><Button disabled={busy} variant="ghost" onClick={onClose}>{zh ? "取消" : "Cancel"}</Button></div>
  </section>;
}
