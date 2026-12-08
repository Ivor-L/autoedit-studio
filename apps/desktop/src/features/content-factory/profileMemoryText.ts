import { useTranslation } from "react-i18next";
import type { MemoryGroup } from "./memory";
const en = {
  title: "Memory", open: "View", empty: "Record on the NexCut phone app; memory syncs here each night.",
  updated: "Updated", recent: "Now", loading: "Loading…", pick: "Choose a note",
  groups: { me: "About me", people: "People", projects: "Ongoing", ideas: "Topic ideas", journal: "Journal", other: "Other" } as Record<MemoryGroup, string>,
};
const zh: typeof en = {
  title: "记忆", open: "查看", empty: "用 NexCut 手机版录音，每晚会把记忆同步到这里。",
  updated: "更新于", recent: "近况", loading: "读取中…", pick: "选择一篇",
  groups: { me: "我", people: "人物", projects: "在推进的事", ideas: "录音选题", journal: "日志", other: "其他" },
};
export const profileMemoryText = (language: string) => language.startsWith("zh") ? zh : en;
export function useProfileMemoryText() { const { i18n } = useTranslation(); return profileMemoryText(i18n.language); }
