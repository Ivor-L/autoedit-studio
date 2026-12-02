import { useEffect } from "react";
import { useAppStore } from "../../stores/app-store";
import { Badge, Button } from "../../components/ui";
import { Modal } from "../content-factory/FactoryParts";
import { AutomationHistory } from "../content-factory/AutomationHistory";
import { useFactory } from "../content-factory/store";
import { useFactoryText } from "../content-factory/text";
import { goToPage } from "../content-factory/shared";
import { useCreatorRouteRequest, consumeCreatorRoute, openCreatorNoticeTarget } from "./jobRoutes";
import { acknowledgeCreatorNavigation } from "./useCreatorJobObserver";
import { useCreatorNoticeText } from "./noticeText";
import { creatorObservationAccount } from "./jobStatus";
import { useSyncExternalStore } from "react";
import { subscribeCreatorJobs } from "./jobStatus";
import { creatorNoticeRequestsAttention } from "./jobNoticeModel";
import "./job-notices.css";
import { WeeklyReviewPanel } from "../content-factory/WeeklyReviewPanel";
import { BreakdownInspector } from "../content-factory/BreakdownInspector";
import { cloud } from "../content-factory/cloud";
import { usePolled } from "../content-factory/shared";
import { useProfileScope, useProfiles } from "../content-factory/profileStore";
import { ProfileEditor } from "../content-factory/ProfileEditor";

export function useCreatorUnread() {
  const accountId = useSyncExternalStore(subscribeCreatorJobs, creatorObservationAccount, creatorObservationAccount);
  const { state } = useFactory();
  // Silent outcomes remain stored without reopening result dialogs or lighting navigation.
  const notices = (state.creatorNotices ?? []).filter(item => item.accountId === accountId && !item.readAt && creatorNoticeRequestsAttention(item));
  return { accountId, notices, edit: false, factory: notices.length > 0 };
}

/** Navigation displays an explicit result list; opening a hub never silently clears every notice. */
export function CreatorNoticeList({ group, onClose }: { group: "factory" | "edit"; onClose: () => void }) {
  const { notices, accountId } = useCreatorUnread();
  const tx = useCreatorNoticeText(), factoryTx = useFactoryText();
  const items = notices.filter(item => (item.kind === "edit" && item.target.kind === "edit" ? "edit" : "factory") === group);
  return <Modal title={tx.title} tx={factoryTx} onClose={onClose} footer={<Button onClick={onClose}>{tx.close}</Button>}>
    <div className="creator-notice-list">{items.map(item => <div key={item.id} className="creator-notice-row">
      <Badge tone={item.status === "failed" ? "error" : "success"}>{tx[item.kind]} · {tx[item.status]}</Badge>
      <span>{item.title}</span>
      <Button onClick={() => { if (accountId) { openCreatorNoticeTarget(accountId, item.id, item.target); onClose(); } }}>{tx.open}</Button>
    </div>)}</div>
  </Modal>;
}

/** Automation has no public discovery-subtab route; show its existing exact-run history directly. */
export function CreatorNoticeHost({ accountId, page }: { accountId: string | null; page: string }) {
  const request = useCreatorRouteRequest(accountId), factoryTx = useFactoryText(), tx = useCreatorNoticeText();
  const scope = useProfileScope(), profiles = useProfiles();
  const { focus, state: factory } = useFactory();
  const sessionId = useAppStore(state => state.activeSessionId);
  useEffect(() => {
    if (!request || !accountId || !["work", "conversation", "calendar"].includes(request.target.kind)) return;
    const opened = request.target.kind === "work" ? page === "projects" && focus.projectId === request.target.projectId
      : request.target.kind === "conversation" ? page === "chat" && sessionId === request.target.sessionId
      : request.target.kind === "calendar" && page === "inspiration" && focus.calendarEntryId === request.target.entryId;
    if (opened) {
      void acknowledgeCreatorNavigation(accountId, request.noticeId).catch(error => console.warn("[creator] acknowledgement failed", error));
      consumeCreatorRoute(request.sequence);
    }
  }, [accountId, page, focus, request, sessionId]);
  const runId = request?.target.kind === "automation" ? request.target.runId : null;
  useEffect(() => {
    if (runId && accountId && request) void acknowledgeCreatorNavigation(accountId, request.noticeId).catch(error => console.warn("[creator] acknowledgement failed", error));
  }, [runId, accountId, request]);
  const inspirationId = request?.target.kind === "inspiration" ? request.target.inspirationId : null;
  const reviewProfile = request?.target.kind === "review" ? request.target.profileId : null;
  const editedProfile = request?.target.kind === "profile" ? request.target.profileId : null;
  const noticeProfile = factory.creatorNotices?.find(item => item.id === request?.noticeId)?.profileId;
  const validProfile = !noticeProfile || noticeProfile === scope.profileId;
  useEffect(() => {
    if (request && (!validProfile || reviewProfile && reviewProfile !== scope.profileId)) consumeCreatorRoute(request.sequence);
  }, [request, validProfile, reviewProfile, scope.profileId]);
  useEffect(() => {
    if (!request || !accountId || !validProfile || (!reviewProfile && !editedProfile)) return;
    void acknowledgeCreatorNavigation(accountId, request.noticeId).catch(error => console.warn("[creator] acknowledgement failed", error));
  }, [request, accountId, reviewProfile, editedProfile, validProfile]);
  if (request && editedProfile && validProfile && editedProfile === scope.profileId) {
    const profile = profiles.profiles.find(item => item.id === editedProfile);
    return profile ? <ProfileEditor key={request.noticeId} existing={profile} onClose={() => consumeCreatorRoute(request.sequence)} /> : null;
  }
  if (request && validProfile && (!reviewProfile || reviewProfile === scope.profileId) && (reviewProfile || inspirationId)) {
    const close = () => consumeCreatorRoute(request.sequence);
    return <Modal title={reviewProfile ? tx.weekly : tx.breakdown} tx={factoryTx} onClose={close} wide footer={<Button onClick={close}>{tx.close}</Button>}>
      {reviewProfile ? <WeeklyReviewPanel key={request.noticeId} profileId={reviewProfile} weekStart={factory.creatorNotices?.find(item => item.id === request.noticeId)?.weekStart} /> : inspirationId ? <NoticeInspiration key={`${accountId}:${inspirationId}`} id={inspirationId} accountId={accountId} noticeId={request.noticeId} /> : null}
    </Modal>;
  }
  if (!runId || !request) return null;
  const close = () => consumeCreatorRoute(request.sequence);
  return <Modal title={tx.automation} tx={factoryTx} onClose={close} footer={<Button onClick={close}>{tx.close}</Button>}>
    <AutomationHistory initialRunId={runId} onClearRun={close} onClose={close} onOpenRecommendations={() => { close(); goToPage("inspiration"); }} />
  </Modal>;
}

function NoticeInspiration({ id, accountId, noticeId }: { id: string; accountId: string | null; noticeId: string }) {
  const tx = useFactoryText(), source = usePolled(() => cloud.getInspiration(id), 0, `notice-source:${id}`);
  useEffect(() => {
    if (source.data && accountId) void acknowledgeCreatorNavigation(accountId, noticeId).catch(error => console.warn("[creator] acknowledgement failed", error));
  }, [source.data, accountId, noticeId]);
  return source.data ? <BreakdownInspector item={source.data} /> : <p role="status">{source.error || tx.loadingContent}</p>;
}
