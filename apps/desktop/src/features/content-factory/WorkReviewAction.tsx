import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Field, Input, Select } from "../../components/ui";
import { createReviewWork, applyPillarSuggestion, stopReviewedPattern } from "./reviewActions";
import { reviewAction, type ContentReview } from "./publishAnalytics";
import type { ContentProject } from "./store";
import { WorkTemplateButton } from "./WorkTemplateButton";
import { reviewMemoryEligible } from "./reviewEvidence";
import { profileScope, scopeIsCurrent } from "./profileScope";
import { saveReviewIdea } from "./reviewIdeas";
import { clearPolledCache, goToPage } from "./shared";

export function WorkReviewAction({ project, review, onPackaging, onClose }: { project: ContentProject; review: ContentReview; onPackaging: () => void; onClose: () => void }) {
  const { i18n } = useTranslation(), zh = i18n.language.startsWith("zh");
  const action = review.conclusion ? reviewAction(review.conclusion) : "none";
  const [text, setText] = useState(action === "new-series" ? `${project.title} · ${zh ? "下一期" : "Next episode"}` : "");
  const [platform, setPlatform] = useState("小红书"), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const needsEvidence = action === "profile" || action === "stop";
  const eligible = reviewMemoryEligible(review, project.id);
  const locked = useRef(false);
  const alive = useRef(true), identity = JSON.stringify([project.id, review.id, review.profileId]);
  const latest = useRef(identity); latest.current = identity;
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const apply = async () => {
    if (locked.current || needsEvidence && !eligible) return;
    const scope = profileScope(), current = () => alive.current && latest.current === identity && scopeIsCurrent(scope);
    locked.current = true; setBusy(true); setError("");
    try {
      if (action === "new-series") { await saveReviewIdea(project.id, review, text, current); if (current()) { clearPolledCache(); goToPage("inspiration"); } }
      if (action === "platform") await createReviewWork(project.id, review, text || project.title, platform);
      if (action === "profile") await applyPillarSuggestion(project, review, text);
      if (action === "stop") await stopReviewedPattern(review);
      if (action === "packaging") onPackaging();
      if (current()) onClose();
    } catch (value) { if (current()) setError(value instanceof Error ? value.message : String(value)); }
    finally { locked.current = false; if (current()) setBusy(false); }
  };
  return <section className="cf-review-result" data-review-action={action}>
    <p>{review.summary}</p>
    {review.conclusion === "scale" && <WorkTemplateButton projectId={project.id} review={review} />}
    {(action === "new-series" || action === "profile") && <Field label={action === "new-series" ? (zh ? "下一期选题" : "Next topic") : (zh ? "建议新增内容支柱（确认后生效）" : "Suggested pillar (applied on confirmation)")}><Input value={text} maxLength={200} onChange={event => setText(event.currentTarget.value)} /></Field>}
    {action === "new-series" ? <p data-review-topic-save>{zh ? "保存为同系列待做选题；之后点开始做才创建作品，不会自动写稿。" : "Save as a same-series library topic. A later Start creates the Work; no automatic writing now."}</p> : null}
    {action === "platform" && <Select aria-label={zh ? "目标平台" : "Target platform"} value={platform} onChange={event => setPlatform(event.currentTarget.value)}>{["抖音", "小红书", "视频号", "B站"].map(value => <option key={value}>{value}</option>)}</Select>}
    {action === "packaging" && <p>{zh ? "在当前作品会话中生成标题、封面字和开头候选，不自动发布。" : "Generate title, cover text and opening candidates in this Work discussion; never auto-publish."}</p>}
    {action === "stop" && <p>{zh ? "确认后写入当前画像的避免记忆。" : "Confirm to save this pattern as a profile avoidance memory."}</p>}
    {needsEvidence && !eligible ? <p role="note" data-review-samples-required>{zh ? "结论所在分组至少需要 4 条样本，才能修改画像或记忆。" : "At least 4 samples in the conclusion cohort are required to change the profile or memory."}</p> : null}
    {error && <p role="alert">{error}</p>}
    <div className="work-actions"><Button disabled={busy || action === "none" || (action === "new-series" || action === "profile") && !text.trim() || needsEvidence && !eligible} variant="primary" onClick={() => void apply()}>{zh ? "确认执行" : "Confirm action"}</Button><Button disabled={busy} variant="ghost" onClick={onClose}>{zh ? "取消" : "Cancel"}</Button></div>
  </section>;
}
