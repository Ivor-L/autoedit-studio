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
import "./job-notices.css";

export function useCreatorUnread() {
  const accountId = useSyncExternalStore(subscribeCreatorJobs, creatorObservationAccount, creatorObservationAccount);
  const { state } = useFactory();
  const notices = (state.creatorNotices ?? []).filter(item => item.accountId === accountId && !item.readAt);
  return { accountId, notices, edit: notices.some(item => item.kind === "edit" && item.target.kind === "edit"),
    factory: notices.some(item => item.kind !== "edit" || item.target.kind !== "edit") };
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
  const { focus } = useFactory();
  const sessionId = useAppStore(state => state.activeSessionId);
  useEffect(() => {
    if (!request || !accountId || request.target.kind === "edit" || request.target.kind === "automation") return;
    const opened = request.target.kind === "work" ? page === "projects" && focus.projectId === request.target.projectId
      : request.target.kind === "conversation" ? page === "chat" && sessionId === request.target.sessionId
      : page === "inspiration" && focus.calendarEntryId === request.target.entryId;
    if (opened) {
      void acknowledgeCreatorNavigation(accountId, request.noticeId).catch(error => console.warn("[creator] acknowledgement failed", error));
      consumeCreatorRoute(request.sequence);
    }
  }, [accountId, page, focus, request, sessionId]);
  const runId = request?.target.kind === "automation" ? request.target.runId : null;
  useEffect(() => {
    if (runId && accountId && request) void acknowledgeCreatorNavigation(accountId, request.noticeId).catch(error => console.warn("[creator] acknowledgement failed", error));
  }, [runId, accountId, request]);
  if (!runId || !request) return null;
  const close = () => consumeCreatorRoute(request.sequence);
  return <Modal title={tx.automation} tx={factoryTx} onClose={close} footer={<Button onClick={close}>{tx.close}</Button>}>
    <AutomationHistory initialRunId={runId} onClearRun={close} onClose={close} onOpenRecommendations={() => { close(); goToPage("inspiration"); }} />
  </Modal>;
}
