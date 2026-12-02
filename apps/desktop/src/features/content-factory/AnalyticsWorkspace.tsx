import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Checkbox, Input, Select } from "../../components/ui";
import { ACCOUNT_EVENT } from "../autoedit/AutoeditAccount";
import { quotedLabel, useConfiguredQuote } from "../creator/useConfiguredQuote";
import { usePolled } from "./shared";
import { analyticsClient, METRIC_FIELDS, metricInputs, parseMetricInputs, reviewAction,
  type ContentReview, type MetricField, type MetricWindow, type PublishRecord } from "./publishAnalytics";
import type { ContentProject } from "./store";
import { PROFILE_EVENT } from "./profileScope";
import { workProductionSeconds } from "./reviewActions";
import { reviewMemoryEligible } from "./reviewEvidence";
import { publicationAttribution } from "./publicationAttribution";
import { runAnalyticsOperation } from "./analyticsOperations";
import "./publish-analytics.css";

const localDateTime = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
const monday = () => { const day = new Date(); day.setDate(day.getDate() - (day.getDay() + 6) % 7); return localDateTime(day).slice(0, 10); };
const words = {
  zh: { title: "发布与复盘", platform: "平台", url: "发布链接", published: "发布时间", sponsored: "商单", save: "标记已发布", remove: "删除记录", metrics: "数据快照", window: "观察窗口", saveMetrics: "保存数据", public: "采集公开数据", screenshot: "识别后台截图", confirm: "核对并保存", source: "来源", manual: "手填", publicSource: "公开数据", screenshotSource: "截图", review: "AI 复盘", baseline: "同类基线", samples: "条样本", median: "中位数", p75: "P75", uncertain: "存在外部因素，归因不确定", insufficient: "样本不足，只记录数据", hypothesis: "假设", criterion: "成功标准", experiment: "唯一实验", execute: "执行建议", remember: "确认并记入画像", retry: "重试", busy: "处理中…", add: "添加发布记录", noRecord: "先记录一次发布", quote: "获取配置报价中…", conclusions: { scale: "加码", repackage: "改包装", change_series: "改系列", adapt_platform: "平台再适配", stop: "停止", insufficient_samples: "样本不足" }, fields: { interactionsRelativeToProfileMedian: "互动量相对本画像中位数", interactions: "互动量", views: "播放", completion: "完播率 (%)", likes: "点赞", comments: "评论", saves: "收藏", shares: "分享", newFollowers: "新关注" } },
  en: { title: "Publish & review", platform: "Platform", url: "Published URL", published: "Published at", sponsored: "Sponsored", save: "Mark published", remove: "Delete record", metrics: "Metric snapshots", window: "Observation window", saveMetrics: "Save metrics", public: "Fetch public metrics", screenshot: "Read dashboard screenshot", confirm: "Confirm & save", source: "Source", manual: "Manual", publicSource: "Public", screenshotSource: "Screenshot", review: "AI review", baseline: "Comparable baseline", samples: "samples", median: "Median", p75: "P75", uncertain: "External factors make attribution uncertain", insufficient: "Insufficient samples; data only", hypothesis: "Hypothesis", criterion: "Success criterion", experiment: "One experiment", execute: "Apply suggestion", remember: "Confirm profile memory", retry: "Retry", busy: "Working…", add: "Add publication", noRecord: "Record a publication first", quote: "Loading configured quote…", conclusions: { scale: "Scale", repackage: "Repackage", change_series: "Change series", adapt_platform: "Adapt platform", stop: "Stop", insufficient_samples: "Insufficient samples" }, fields: { interactionsRelativeToProfileMedian: "Interactions relative to profile median", interactions: "Interactions", views: "Views", completion: "Completion (%)", likes: "Likes", comments: "Comments", saves: "Saves", shares: "Shares", newFollowers: "New followers" } },
};

export function AnalyticsWorkspace({ project, profileId, onRecords, onAction }: {
  project: ContentProject; profileId?: string; onRecords?: (records: PublishRecord[]) => void;
  onAction?: (action: ReturnType<typeof reviewAction>, review: ContentReview) => void;
}) {
  const { i18n } = useTranslation(); const tx = words[i18n.language.startsWith("zh") ? "zh" : "en"];
  const records = usePolled(() => analyticsClient.records(project.id, profileId), 0, `publish:${profileId}:${project.id}`);
  const snapshots = usePolled(() => analyticsClient.snapshots(project.id, profileId), 0, `metrics:${profileId}:${project.id}`);
  const [platform, setPlatform] = useState("抖音"), [url, setUrl] = useState("");
  const [publishedAt, setPublishedAt] = useState(() => localDateTime(new Date()));
  const [sponsored, setSponsored] = useState(false), [selected, setSelected] = useState("");
  const [factors, setFactors] = useState<PublishRecord["externalFactors"]>([]);
  const reminders = usePolled(() => analyticsClient.reminders(profileId), 60_000, `metric-reminders:${profileId}`);
  const weekly = usePolled(() => analyticsClient.weekly(monday(), profileId), 0, `weekly:${profileId}`);
  const [window, setWindow] = useState<MetricWindow>("72h");
  const [values, setValues] = useState<Partial<Record<MetricField, string>>>({});
  const [ocr, setOcr] = useState<string | null>(null), [review, setReview] = useState<ContentReview | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const [image, setImage] = useState<File | null>(null);
  const epoch = useRef(0), alive = useRef(true), lock = useRef(false), operations = useRef(new Map<string, string>());
  useEffect(() => {
    alive.current = true; operations.current.clear();
    const changed = () => { epoch.current++; operations.current.clear(); setSelected(""); setValues({}); setReview(null); setOcr(null); setImage(null); };
    globalThis.window.addEventListener(ACCOUNT_EVENT, changed);
    globalThis.window.addEventListener(PROFILE_EVENT, changed);
    return () => { alive.current = false; epoch.current++; globalThis.window.removeEventListener(ACCOUNT_EVENT, changed); globalThis.window.removeEventListener(PROFILE_EVENT, changed); };
  }, [project.id, profileId]);
  useEffect(() => { if (records.data) onRecords?.(records.data.items); }, [records.data]);
  const list = records.data?.items ?? [];
  const record = list.find(item => item.id === selected) ?? list[0];
  const operation = (key: string) => { const known = operations.current.get(key); if (known) return known; const id = crypto.randomUUID(); operations.current.set(key, id); return id; };
  const run = async (fn: (current: () => boolean) => Promise<void>) => {
    if (lock.current) return;
    lock.current = true; const at = epoch.current; setBusy(true); setError(null);
    const current = () => alive.current && epoch.current === at;
    try { await fn(current); } catch (value) { if (current()) setError(value instanceof Error ? value.message : String(value)); }
    finally { lock.current = false; if (current()) setBusy(false); }
  };
  const fetchQuote = useConfiguredQuote(`/api/cloud/content/metrics/public/quote${profileId ? `?profileId=${encodeURIComponent(profileId)}` : ""}`, record ? { featureKey: "nexcut_metrics_fetch" } : null);
  const ocrQuote = useConfiguredQuote(`/api/cloud/content/metrics/ocr/quote${profileId ? `?profileId=${encodeURIComponent(profileId)}` : ""}`, image ? { featureKey: "nexcut_metrics_ocr" } : null);
  const reviewQuote = useConfiguredQuote(`/api/cloud/content/reviews/quote${profileId ? `?profileId=${encodeURIComponent(profileId)}` : ""}`, record ? { featureKey: "nexcut_content_review" } : null);
  const saveSnapshot = () => run(async current => {
    if (!record) return;
    const metrics = parseMetricInputs(values), source = ocr ? "screenshot" as const : "manual" as const;
    await analyticsClient.saveMetrics({ recordId: record.id, window, metrics, source, operationId: operation(JSON.stringify([record.id, window, metrics, source, ocr])), confirmed: true, ...(ocr ? { ocrJobId: ocr } : {}) }, profileId);
    if (current()) { setOcr(null); await snapshots.reload(); }
  });
  return <section className="cf-analytics" data-analytics-workspace={project.id}>
    <h3>{tx.title}</h3>
    {reminders.data?.items.filter(item => item.projectId === project.id).map(item => <p key={`${item.recordId}:${item.window}`} role="status">{item.platform} · {item.window} {i18n.language.startsWith("zh") ? "数据待补充" : "metrics due"}</p>)}
    {weekly.data && <details data-weekly-review><summary>{i18n.language.startsWith("zh") ? "画像周报" : "Profile weekly report"} · {weekly.data.weekStart}</summary><p>{i18n.language.startsWith("zh") ? "发布数" : "Publications"}: {weekly.data.publishedCount} · {i18n.language.startsWith("zh") ? "总制作耗时" : "Production time"}: {weekly.data.productionSeconds === null ? "—" : `${Math.round(weekly.data.productionSeconds / 60)} min`}</p><p>{weekly.data.cohorts.some(item => item.sampleCount >= 3) ? tx.baseline : tx.insufficient}</p>{weekly.data.experiment && <p>{tx.experiment}: {weekly.data.experiment.hypothesis}</p>}</details>}
    {(error || records.error || snapshots.error) && <div role="alert">{error ?? records.error ?? snapshots.error}<Button size="sm" onClick={() => { void records.reload(); void snapshots.reload(); }}>{tx.retry}</Button></div>}
    <form className="cf-publish-record-form" onSubmit={event => { event.preventDefault(); void run(async current => {
      const saved = await analyticsClient.saveRecord({ projectId: project.id, platform, url, publishedAt: new Date(publishedAt).toISOString(), isSponsored: sponsored,
        contentType: project.series ? "series" : project.presenterMode === "recorded" ? "edit" : "presenter", series: project.series, productionSeconds: workProductionSeconds(project), externalFactors: factors, attribution: publicationAttribution(project) }, profileId);
      if (current()) { setSelected(saved.record.id); setUrl(""); await records.reload(); }
    }); }}>
      <Select aria-label={tx.platform} value={platform} onChange={event => setPlatform(event.currentTarget.value)}>{["抖音", "视频号", "小红书", "B站"].map(item => <option key={item}>{item}</option>)}</Select>
      <Input aria-label={tx.url} type="url" placeholder={tx.url} value={url} onChange={event => setUrl(event.currentTarget.value)} required maxLength={2000} />
      <Input aria-label={tx.published} type="datetime-local" value={publishedAt} onChange={event => setPublishedAt(event.currentTarget.value)} required />
      <Checkbox checked={sponsored} onChange={event => setSponsored(event.currentTarget.checked)} label={tx.sponsored} />
      {(["hotspot", "paidTraffic", "unknown"] as const).map(value => <Checkbox key={value} checked={factors.includes(value)} label={i18n.language.startsWith("zh") ? ({ hotspot: "热点", paidTraffic: "投流", unknown: "外部因素不明" })[value] : ({ hotspot: "Trending topic", paidTraffic: "Paid traffic", unknown: "Unknown factors" })[value]} onChange={event => { const checked = event.currentTarget.checked; setFactors(previous => checked ? [...previous, value] : previous.filter(item => item !== value)); }} />)}
      <Button type="submit" variant="primary" disabled={busy || !url.trim()}>{tx.save}</Button>
    </form>
    {list.map(item => <article className="cf-publish-record" key={item.id}><Button disabled={busy} variant={record?.id === item.id ? "secondary" : "ghost"} onClick={() => { setSelected(item.id); setValues({}); setOcr(null); }}>{item.platform} · {new Date(item.publishedAt).toLocaleString(i18n.language)}</Button><a href={item.url} target="_blank" rel="noreferrer">{item.url}</a><Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(async current => { await analyticsClient.deleteRecord(item.id, profileId); if (current()) await records.reload(); })}>{tx.remove}</Button></article>)}
    {!record ? <p className="cf-meta">{tx.noRecord}</p> : <>
      <div className="cf-analytics-head"><h4>{tx.metrics} · {record.platform}</h4><Select disabled={busy} aria-label={tx.window} value={window} onChange={event => { setWindow(event.currentTarget.value as MetricWindow); setReview(null); setValues({}); setOcr(null); }}>{["24h", "72h", "7d"].map(item => <option key={item}>{item}</option>)}</Select></div>
      <div className="cf-metrics-inputs">{METRIC_FIELDS.map(field => <label key={field}><span>{tx.fields[field]}</span><Input inputMode="decimal" type="number" min={0} max={field === "completion" ? 100 : undefined} step={field === "completion" ? "any" : 1} value={values[field] ?? ""} onChange={event => { const value = event.currentTarget.value; setValues(prev => ({ ...prev, [field]: value })); }} /></label>)}</div>
      <div className="cf-analytics-actions"><Button disabled={busy || !Object.values(values).some(Boolean)} onClick={() => void saveSnapshot()}>{ocr ? tx.confirm : tx.saveMetrics}</Button>
        <Button disabled={busy || !fetchQuote.quote || fetchQuote.quote.sufficient === false} onClick={() => void run(async current => {
          const result = await runAnalyticsOperation(operations.current, `public:${record.id}:${window}`, id => analyticsClient.fetchPublic(record.id, window, id, profileId));
          if (!current()) return;
          if (result.status !== "completed" || !result.result) throw new Error(result.error || result.status);
          setValues({}); setOcr(null); await snapshots.reload(); await reminders.reload();
        })}>{quotedLabel(tx.public, fetchQuote.quote, i18n.language)}</Button>
        <Input aria-label={tx.screenshot} type="file" accept="image/png,image/jpeg" onChange={event => setImage(event.currentTarget.files?.[0] ?? null)} />
        <Button disabled={busy || !image || !ocrQuote.quote || ocrQuote.quote.sufficient === false} onClick={() => void run(async current => {
          if (!image) return;
          const submittedImage = image;
          const result = await runAnalyticsOperation(operations.current, `ocr:${image.name}:${image.size}:${image.lastModified}`, id => analyticsClient.ocr(submittedImage, id, profileId));
          if (!current()) return;
          if (result.status !== "completed" || !result.result) throw new Error(result.error || result.status);
          setValues(metricInputs(result.result.metrics)); setOcr(result.jobId);
        })}>{quotedLabel(tx.screenshot, ocrQuote.quote, i18n.language)}</Button>
      </div>
      <div className="cf-metric-history">{snapshots.data?.items.filter(item => item.recordId === record.id).map(item => <article key={item.id}><strong>{item.window}</strong><span>{new Date(item.capturedAt).toLocaleString(i18n.language)} · {item.source === "public" ? tx.publicSource : item.source === "screenshot" ? tx.screenshotSource : tx.manual}</span><p>{METRIC_FIELDS.filter(key => item.metrics[key] !== undefined).map(key => `${tx.fields[key]}: ${key === "completion" ? (item.metrics[key]! * 100).toFixed(1) : item.metrics[key]}`).join(" · ")}</p></article>)}</div>
      <div className="cf-analytics-actions"><Button disabled={busy} onClick={() => void run(async current => { const value = await analyticsClient.review(project.id, window, operation(`preview:${window}`), false, profileId); if (current()) setReview(value); })}>{tx.baseline}</Button><Button disabled={busy || !reviewQuote.quote || reviewQuote.quote.sufficient === false} onClick={() => void run(async current => { const value = await runAnalyticsOperation(operations.current, `review:${project.id}:${window}`, id => analyticsClient.review(project.id, window, id, true, profileId)); if (current()) setReview(value); })}>{quotedLabel(tx.review, reviewQuote.quote, i18n.language)}</Button></div>
      {review && <section className="cf-review-result">{review.conclusion && <h4>{tx.conclusions[review.conclusion]}</h4>}{review.summary && <p>{review.summary}</p>}{review.uncertain && <p role="note">{tx.uncertain}</p>}{review.conclusion === "insufficient_samples" && <p>{tx.insufficient}</p>}
        {review.cohorts.map((cohort, i) => <article key={i}><strong>{cohort.platform} · {cohort.sampleCount} {tx.samples}</strong><div className="cf-cohort-stats">{Object.entries(cohort.stats).filter(([, value]) => value.n > 0).map(([key, value]) => <p key={key} data-stat-field={key}>{tx.fields[key as MetricField] ?? key}: {tx.median} {value.median === null ? "—" : key === "interactionsRelativeToProfileMedian" ? `${value.median}×` : value.median} · {tx.p75} {value.p75 === null ? "—" : key === "interactionsRelativeToProfileMedian" ? `${value.p75}×` : value.p75}</p>)}</div></article>)}
        {review.experiment && <div><h4>{tx.experiment}: {review.experiment.variable}</h4><p>{tx.hypothesis}: {review.experiment.hypothesis}</p><p>{tx.criterion}: {review.experiment.successCriterion} · {review.experiment.window}</p></div>}
        {review.conclusion && reviewAction(review.conclusion) !== "none" && onAction && <Button onClick={() => onAction(reviewAction(review.conclusion!), review)}>{tx.execute}</Button>}
        {review.id && profileId && reviewMemoryEligible(review, project.id) && review.summary && <Button disabled={busy} onClick={() => void run(async () => { await analyticsClient.memory(profileId, { id: `review-${review.id}`, kind: review.conclusion === "stop" ? "avoid" : "topic", text: review.summary!.slice(0, 1000), stage: review.conclusion === "stop" ? "stopped" : "observed", refId: review.id!, confirmed: true }); })}>{tx.remember}</Button>}
      </section>}
    </>}
  </section>;
}
