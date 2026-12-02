import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/ui";
import { quotedLabel, useConfiguredQuote } from "../creator/useConfiguredQuote";
import { analyticsClient, type ContentReview, type WeeklyReview } from "./publishAnalytics";
import { runAnalyticsOperation } from "./analyticsOperations";
import { applyProfileMemory } from "./profileStore";
import { profileScope, scopeIsCurrent } from "./profileScope";
import { reviewMemoryEligible } from "./reviewEvidence";
import { usePolled } from "./shared";
import "./publish-analytics.css";

const copy = {
 en: { title: "Profile weekly report", publications: "Publications", time: "Production time", strongest: "Strongest observed content", views: "Views relative to comparable median", interactions: "Interactions relative to profile median", unknown: "Insufficient comparable evidence", insufficient: "Insufficient samples; data only. No paid interpretation was run.", review: "AI weekly review", memory: "Confirm & save profile memory", saved: "Saved to profile", retry: "Retry read", refresh: "Refresh quote", failure: "Weekly report operation failed; retry", invalid: "Invalid weekly report response", samples: "At least 4 observed samples in the conclusion cohort are required to save memory." },
 zh: { title: "画像周报", publications: "发布数", time: "总制作耗时", strongest: "最强观测内容", views: "播放量相对可比分组中位数", interactions: "互动量相对本画像中位数", unknown: "可比证据不足", insufficient: "样本不足，仅记录数据；未执行付费解读。", review: "AI 周复盘", memory: "确认并写入画像记忆", saved: "已写入画像", retry: "重新读取", refresh: "刷新报价", failure: "周报操作失败，请重试", invalid: "周报回执无效", samples: "结论所在分组至少有 4 条有效样本，才能写入记忆。" },
};
export function WeeklyReportPanel({ profileId, weekStart, initiallyOpen = false, onViewed }: { profileId: string; weekStart: string; initiallyOpen?: boolean; onViewed?: () => void }) {
 const { i18n } = useTranslation(), tx = copy[i18n.language.startsWith("zh") ? "zh" : "en"];
 const scope = profileScope(), ownerKey = JSON.stringify([scope.accountId, profileId, scope.epoch, weekStart]);
 const latest = useRef(ownerKey); latest.current = ownerKey;
 const alive = useRef(true), locked = useRef(false), operations = useRef(new Map<string, string>());
 const admission = useRef<AbortController | null>(null);
 const [open, setOpen] = useState(initiallyOpen), [busy, setBusy] = useState(false), [error, setError] = useState("");
 const [review, setReview] = useState<ContentReview | null>(null), [saved, setSaved] = useState("");
 const report = usePolled(async () => {
  const value = await analyticsClient.weekly(weekStart, profileId);
  if (!value || value.profileId !== profileId || value.weekStart !== weekStart || !Array.isArray(value.cohorts)
   || !Number.isInteger(value.publishedCount) || value.publishedCount < 0) throw Error(tx.invalid);
  return value;
 }, 0, `weekly:${profileId}:${weekStart}`);
 const quote = useConfiguredQuote(`/api/cloud/content/reviews/quote?profileId=${encodeURIComponent(profileId)}`, open ? { featureKey: "nexcut_content_review" } : null);
 useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
 useEffect(() => { operations.current.clear(); setReview(null); setSaved(""); setError(""); return () => { admission.current?.abort(); }; }, [ownerKey]);
 const current = () => alive.current && latest.current === ownerKey && scope.profileId === profileId && scopeIsCurrent(scope);
 const viewed = useRef("");
 useEffect(() => { if (open && report.data && current() && viewed.current !== ownerKey) { viewed.current = ownerKey; onViewed?.(); } }, [open, report.data, ownerKey]); // eslint-disable-line react-hooks/exhaustive-deps
 const checkedReview = (value: ContentReview | undefined | null) => {
  if (!value || value.profileId !== profileId || !value.id || value.projectId != null || !Array.isArray(value.cohorts)
   || !value.conclusion || !["scale", "repackage", "change_series", "adapt_platform", "stop", "insufficient_samples"].includes(value.conclusion)
   || value.conclusion !== "insufficient_samples" && (typeof value.summary !== "string" || !value.summary.trim())
   || value.status && value.status !== "completed") return null;
  return value;
 };
 const interpretation = checkedReview(review || report.data?.review);
 const run = async (action: () => Promise<void>) => {
  if (locked.current || !current()) return;
  locked.current = true; setBusy(true); setError("");
  try { await action(); } catch (value) { if (current()) setError(value instanceof Error ? value.message : tx.failure); }
  finally { locked.current = false; if (current()) setBusy(false); }
 };
 const interpret = () => run(async () => {
  const controller = new AbortController(); admission.current = controller;
  const result = await runAnalyticsOperation(operations.current, ownerKey, id => analyticsClient.weeklyReview(weekStart, id, profileId, controller.signal));
  if (!current()) return;
  const checked = checkedReview(result); if (!checked) throw Error(tx.invalid);
  setReview(checked); setSaved("");
 });
 const remember = () => run(async () => {
  if (!interpretation || !reviewMemoryEligible(interpretation)) throw Error(tx.samples);
  const value = await applyProfileMemory(profileId, { id: `weekly-${interpretation.id}`, kind: interpretation.conclusion === "stop" ? "avoid" : "topic",
   text: interpretation.summary!.slice(0, 1000), stage: interpretation.conclusion === "stop" ? "stopped" : "observed", refId: interpretation.id!, confirmed: true });
  if (!current()) return;
  if (value.memory?.id !== `weekly-${interpretation.id}` || value.memory.confirmedByUser !== true) throw Error(tx.invalid);
  setSaved(interpretation.id!);
 });
 const value: WeeklyReview | null = report.data;
 return <details data-weekly-review open={open} onToggle={event => setOpen(event.currentTarget.open)}>
  <summary>{tx.title} · {weekStart}</summary>
  {open ? <div className="cf-weekly-report" data-weekly-report={weekStart}>
   {(report.error || error) ? <p role="alert">{error || report.error}<Button size="sm" onClick={() => void report.reload()}>{tx.retry}</Button></p> : null}
   {value ? <><p>{tx.publications}: {value.publishedCount} · {tx.time}: {value.productionSeconds == null ? "—" : `${Math.round(value.productionSeconds / 60)} min`}</p>
    {value.strongestContent ? <article data-weekly-strongest><strong>{tx.strongest}</strong><p>{String(value.strongestContent.attribution?.title || (value.strongestContent.attribution?.topic as { title?: string } | undefined)?.title || value.strongestContent.projectId)}</p>
     {value.strongestBasis ? <p>{value.strongestBasis === "views_relative_to_cohort_median" ? tx.views : tx.interactions}: {value.strongestScore == null ? "—" : `${value.strongestScore}×`}</p> : null}</article> : <p>{tx.unknown}</p>}
    <Button data-action="weekly-ai-review" disabled={busy || !quote.quote || quote.quote.sufficient === false} onClick={() => void interpret()}>{quotedLabel(tx.review, quote.quote, i18n.language)}</Button>
    {quote.error ? <Button onClick={quote.refresh}>{tx.refresh}</Button> : null}
    {interpretation ? <section data-weekly-interpretation><p>{interpretation.conclusion === "insufficient_samples" ? tx.insufficient : interpretation.summary}</p>{interpretation.experiment ? <p>{interpretation.experiment.hypothesis} · {interpretation.experiment.successCriterion}</p> : null}
     {reviewMemoryEligible(interpretation) ? <Button data-action="weekly-memory-confirm" disabled={busy || saved === interpretation.id} onClick={() => void remember()}>{saved === interpretation.id ? tx.saved : tx.memory}</Button> : <p role="note">{tx.samples}</p>}
    </section> : null}
   </> : null}
  </div> : null}
 </details>;
}
