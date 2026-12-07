import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/ui";
import { useCreatorRouteRequest, consumeCreatorRoute } from "../creator/jobRoutes";
import { creatorNotices, readCreatorNotice } from "../creator/jobNotices";
import { Modal } from "./FactoryParts";
import { useProfileScope } from "./profileStore";
import { scopeIsCurrent } from "./profileScope";
import { useFactoryText } from "./text";
import { WeeklyReportPanel } from "./WeeklyReportPanel";

/** Notification intent opens its exact owned report; only a loaded visible report is read. */
export function WeeklyNoticeRoute() {
 const scope = useProfileScope(), request = useCreatorRouteRequest(scope.accountId), tx = useFactoryText();
 const [target, setTarget] = useState<{ id: string; profileId: string; weekStart: string; epoch: number } | null>(null);
 const [error, setError] = useState("");
 const alive = useRef(true);
 useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
 useEffect(() => {
  if (!request || request.target.kind !== "review" || request.target.profileId !== scope.profileId || !scope.accountId) return;
  const notice = creatorNotices(scope.accountId).find(item => item.id === request.noticeId && item.kind === "weekly" && item.profileId === scope.profileId);
  if (!notice?.weekStart || !/^\d{4}-\d{2}-\d{2}$/.test(notice.weekStart) || !Number.isFinite(Date.parse(notice.weekStart))) return;
  setTarget({ id: notice.id, profileId: scope.profileId, weekStart: notice.weekStart, epoch: scope.epoch }); setError("");
  consumeCreatorRoute(request.sequence);
 }, [request, scope]);
 if (!target || target.epoch !== scope.epoch || target.profileId !== scope.profileId || !scope.accountId) return null;
 const current = () => alive.current && scopeIsCurrent(scope);
 return <Modal title={target.weekStart} tx={tx} onClose={() => setTarget(null)} wide footer={<Button onClick={() => setTarget(null)}>{tx.close}</Button>}>
  {error ? <p role="alert">{error}</p> : null}
  <WeeklyReportPanel key={`${scope.epoch}:${target.id}`} profileId={target.profileId} weekStart={target.weekStart} initiallyOpen onViewed={() => {
   void readCreatorNotice(scope.accountId!, target.id, current).catch(value => { if (current()) setError(value instanceof Error ? value.message : String(value)); });
  }} />
 </Modal>;
}
