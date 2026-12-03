import { useTranslation } from "react-i18next";
import { Button } from "../../components/ui";
import { calendar } from "./calendar";
import { useProfileScope } from "./profileStore";
import { belongsToProfile } from "./profileScope";
import { usePolled } from "./shared";
import type { ContentProject } from "./store";

/** GET-only receipt projection; viewing cannot authorize another production run. */
export function CalendarWorkRunCard({ project }: { project: ContentProject }) {
 const { i18n } = useTranslation(), zh = i18n.language.startsWith("zh"), scope = useProfileScope();
 const owned = !!project.calendarEntryId && project.calendarAccountId === scope.accountId && belongsToProfile(project, scope);
 const result = usePolled(owned ? signal => calendar.get(project.calendarEntryId!, signal) : null, 0, `calendar-run:${project.id}:${project.calendarEntryId}`);
 const item = result.data?.item, run = item?.productionRun;
 if (!owned) return null;
 if (result.error) return <div className="work-run-card" role="alert">{result.error}<Button size="sm" onClick={() => void result.reload()}>{zh ? "重新读取" : "Retry read"}</Button></div>;
 if (!item || item.id !== project.calendarEntryId || item.profileId !== scope.profileId || !run || typeof run.id !== "string"
  || !["queued", "processing", "completed", "failed", "cancelled", "uncertain"].includes(run.status)
  || typeof run.credits !== "number" || !Number.isFinite(run.credits) || run.credits < 0) return null;
 const status = ({ queued: zh ? "待处理" : "Queued", processing: zh ? "生产中" : "Producing", completed: zh ? "已完成" : "Completed", failed: zh ? "失败" : "Failed", cancelled: zh ? "已取消" : "Cancelled", uncertain: zh ? "待核对" : "Awaiting reconciliation" })[run.status];
 return <section className="work-run-card" data-calendar-run={run.id}><strong>{zh ? "日历生产运行" : "Calendar production run"} · {status}</strong><p>{run.startedAt} · {run.credits} {zh ? "积分" : "credits"}</p></section>;
}
