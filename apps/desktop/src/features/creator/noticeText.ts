import { useTranslation } from "react-i18next";
import type { CreatorNotice } from "./jobNotices";
const en = { presenter: "Presenter", edit: "Edit", calendar: "Calendar production", automation: "Automatic topics", done: "completed", failed: "failed", unread: "Unread task outcomes", open: "Open result", title: "Task outcomes", close: "Close" };
const zh: typeof en = { presenter: "口播", edit: "剪辑", calendar: "日历补产", automation: "自动选题", done: "已完成", failed: "失败", unread: "未读任务结果", open: "打开结果", title: "任务结果", close: "关闭" };
export const creatorNoticeText = (language: string) => language.startsWith("zh") ? zh : en;
export function noticeNativeCopy(notice: CreatorNotice, language: string) {
  const tx = creatorNoticeText(language);
  return { title: `${tx[notice.kind]} · ${tx[notice.status]}`, body: notice.title.trim().replace(/[\x00-\x1f]/g, " ").slice(0, 240) || tx.open };
}
export function useCreatorNoticeText() { const { i18n } = useTranslation(); return creatorNoticeText(i18n.language); }
