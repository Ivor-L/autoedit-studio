import { useTranslation } from "react-i18next";

const en = {
  running: "The local agent is choosing topics…", openSession: "Open session", failed: "Topics were not generated",
  audience: "For", goal: "Takeaway", anchor: "Credibility", titleExample: "Example title",
  breakdownRunning: "Choosing topics for your profile…", generate: "Choose topics", noTopics: "No topics yet.",
  auto: "Auto topics", autoHint: "While NexCut is open, the local agent picks new topics from collected material on this schedule. A missed run happens the next time the app opens.",
  autoEnabled: "Enabled", daily: "Daily", weekly: "Weekly", weekday: "Day", time: "Time", count: "Topics per run",
  weekdays: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], save: "Save", close: "Close",
  autoNext: "Next run", autoLast: "Last run", autoOff: "Off",
};
type LocalTopicsText = typeof en;
const zh: LocalTopicsText = {
  running: "本机 Agent 正在出选题…", openSession: "查看会话", failed: "这次没有出选题",
  audience: "讲给谁", goal: "看完能得到", anchor: "背书", titleExample: "标题示例",
  breakdownRunning: "正在按你的画像出选题…", generate: "出选题", noTopics: "还没有选题。",
  auto: "自动选题", autoHint: "NexCut 开着时，本机 Agent 按下面的时间从采集到的素材里出新选题；错过的那次会在下次打开应用时补上。",
  autoEnabled: "开启", daily: "每天", weekly: "每周", weekday: "星期", time: "时间", count: "每次几个",
  weekdays: ["周日", "周一", "周二", "周三", "周四", "周五", "周六"], save: "保存", close: "关闭",
  autoNext: "下次", autoLast: "上次", autoOff: "未开启",
};
export const localTopicsText = (language?: string): LocalTopicsText => language?.toLowerCase().startsWith("zh") ? zh : en;
export function useLocalTopicsText() { const { i18n } = useTranslation(); return localTopicsText(i18n.language); }
