import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/ui";
import { quotedLabel, useConfiguredQuote } from "../creator/useConfiguredQuote";
import { analyticsClient, type ContentReview } from "./publishAnalytics";
import { usePolled } from "./shared";
import { belongsToProfile, profileScope, scopeIsCurrent } from "./profileScope";
import { useFactory } from "./store";
import { iterationWeekStart } from "./iterationNotices";
import { workProductionSeconds } from "./reviewActions";
import { projectReportInput } from "./projectReporting";

export function WeeklyReviewPanel({ profileId, weekStart }: { profileId: string; weekStart?: string }) {
  const { i18n } = useTranslation(), zh = i18n.language.startsWith("zh"), week = weekStart ?? iterationWeekStart();
  const report = usePolled(() => analyticsClient.weekly(week, profileId), 0, `profile-week:${profileId}:${week}`);
  const { state } = useFactory(), scope = profileScope();
  const [review, setReview] = useState<ContentReview | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const operation = useRef(crypto.randomUUID()), lock = useRef(false);
  const quote = useConfiguredQuote(`/api/cloud/content/reviews/quote?profileId=${encodeURIComponent(profileId)}`, { weekStart: week });
  const from = Date.parse(`${week}T00:00:00Z`), until = from + 7 * 86400000;
  const projects = state.projects.filter(project => {
    if (!belongsToProfile(project, scope)) return false;
    const at = Date.parse(projectReportInput(project).completedAt ?? "");
    return Number.isFinite(at) && at >= from && at < until;
  });
  const times = projects.map(workProductionSeconds).filter((value): value is number => value !== undefined);
  const generate = async () => {
    if (lock.current || !quote.quote || quote.quote.sufficient === false) return;
    lock.current = true; setBusy(true); setError(""); const owner = profileScope();
    try { const result = await analyticsClient.weeklyReview(week, operation.current, profileId); if (scopeIsCurrent(owner)) setReview(result); }
    catch (value) { if (scopeIsCurrent(owner)) setError(value instanceof Error ? value.message : String(value)); }
    finally { lock.current = false; if (scopeIsCurrent(owner)) setBusy(false); }
  };
  return <section className="cf-review-result" data-profile-weekly={profileId}>
    <h3>{zh ? "画像周报" : "Profile weekly report"} · {week}</h3>
    {(report.error || error) && <p role="alert">{error || report.error}<Button onClick={() => void report.reload()}>{zh ? "重试" : "Retry"}</Button></p>}
    <p>{zh ? "本机已完成作品" : "Completed local works"}: {projects.length} · {zh ? "已发布" : "Published"}: {report.data?.publishedCount ?? "—"}</p>
    <p>{zh ? "已记录制作耗时" : "Recorded production time"}: {times.length ? `${Math.round(times.reduce((a, b) => a + b, 0) / 60)} min` : "—"}</p>
    {report.data?.strongestContent && <p>{zh ? "最强内容" : "Strongest content"}: {state.projects.find(project => project.id === report.data!.strongestContent!.projectId)?.title ?? report.data.strongestContent.projectId}</p>}
    {report.data?.cohorts.map((cohort, index) => <p key={index}>{cohort.platform} · {cohort.contentType} · {cohort.sampleCount} {zh ? "条样本" : "samples"} · {cohort.sampleCount < 3 ? (zh ? "样本不足，只记录" : "Insufficient samples; data only") : (zh ? "可比较基线" : "Comparable baseline")}</p>)}
    <Button disabled={busy || !quote.quote || quote.quote.sufficient === false} onClick={() => void generate()}>{quotedLabel(zh ? "生成下周唯一实验" : "Generate next week's single experiment", quote.quote, i18n.language)}</Button>
    {review && <div><p>{review.summary}</p>{review.experiment && <><strong>{zh ? "唯一实验" : "One experiment"}: {review.experiment.variable}</strong><p>{review.experiment.hypothesis}</p><p>{review.experiment.successCriterion} · {review.experiment.window}</p></>}</div>}
  </section>;
}
