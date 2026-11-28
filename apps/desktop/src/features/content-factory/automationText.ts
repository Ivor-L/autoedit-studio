import { useTranslation } from "react-i18next";
import { CloudError } from "./cloud";

const en = {
  title: "Discovery automation", settings: "Automation settings", enabled: "Enabled", disabled: "Disabled", unread: "Unread notices",
  loading: "Loading…", retry: "Retry read", close: "Close", cancel: "Cancel preview", more: "Load more", empty: "No records yet.",
  login: "Sign in to view automation. Manual discovery remains available.", missing: "This server does not support automation yet. Manual discovery remains available.",
  workerOff: "The deployment automation worker is off. Enabling is blocked; disabled settings and pause remain available.",
  legacy: "Pause the legacy collection schedule in the collection radar settings first. Automation cannot be enabled alongside it.",
  manual: "Open recommendations", serverOwned: "Opt-in only. The server runs the schedule even while this app is closed. Saving does not run a task now.",
  readFree: "Viewing, polling, history and notice acknowledgements are free and never start collection or AI work.",
  style: "Only concise rules from the selected local style are read when you request a preview. No raw samples or mini-program sync.",
  enable: "Enable schedule", collect: "Collect inspiration", recommend: "Recommend topics", notify: "In-app notices (not OS or WeChat push)",
  frequency: "Frequency", daily: "Daily", weekly: "Weekly", weekday: "Weekday (Monday = 0)", time: "Local time (HH:MM)", timezone: "Schedule IANA timezone",
  zoneHint: "The server validates the IANA timezone. This timezone only controls scheduling, not budget resets.",
  maxRequestsPerRun: "Maximum collection requests / run", perRunCredits: "Credit cap / run", dailyCredits: "Credit cap / UTC day", monthlyCredits: "Credit cap / UTC month",
  dailyRequests: "Request cap / UTC day", monthlyRequests: "Request cap / UTC month", topicLimit: "Topic limit (1–8)",
  utc: "Budget periods: UTC calendar day and UTC calendar month, independent of the schedule timezone.",
  usageHint: "Usage includes active credit reservations and attempted requests. Limits are authorization caps, not prices.",
  stagesInvalid: "Enable at least one stage.", limitsInvalid: "Use positive finite limits: per-run ≤ daily ≤ monthly, whole request counts, and 1–8 topics.",
  scheduleInvalid: "Enter a valid HH:MM time, IANA timezone and weekday from 0 to 6.", noDirection: "Save a content direction before enabling automation.",
  preview: "Preview enablement (free)", saving: "Working…", saveDisabled: "Save disabled settings (free)", confirm: "Confirm and save schedule",
  consent: "Review the server estimate below. Confirmation authorizes future scheduled runs within these caps, not an immediate run.",
  collectionRequests: "Estimated collection requests / run", collectionCredits: "Estimated collection credits / run", recommendationCredits: "Estimated recommendation credits / run",
  maxCredits: "Maximum estimated credits / run", balance: "Current balance", expires: "Preview expires", directionRevision: "Direction revision", revision: "Config revision",
  stale: "The direction changed. Keep your inputs and request a new preview for the current direction.", expired: "This preview expired. Cancel it and request a new preview.",
  overBudget: "The server estimate exceeds your caps or balance. Cancel and adjust limits or balance before a new preview.",
  conflict: "Configuration, direction or pricing changed. Your inputs are retained. Review current state and request a new preview; never reuse the old preview.",
  creditsError: "Insufficient credits. Your inputs are retained; review your balance before requesting another preview.",
  serviceError: "Automation service is unavailable. Inputs are retained. You can retry this read or request a new preview later.",
  invalid: "The server rejected these settings. Check the schedule, limits and direction; your inputs are retained.",
  error: "The request failed. Inputs and records are retained. Please try again explicitly.",
  pause: "Pause automation (free)", pauseHint: "Pause stops new stages. Already accepted work is observed and settled, not blindly resubmitted.",
  nextRun: "Next scheduled run", lastRun: "Last run", none: "Not scheduled", usage: "UTC budget usage", dayCredits: "Day credits", monthCredits: "Month credits", dayRequests: "Day requests", monthRequests: "Month requests",
  history: "Run history", detail: "Run details", notices: "In-app notices", read: "Mark read", readDone: "Read", open: "Open", openRun: "View run",
  scheduledAt: "Scheduled", startedAt: "Started", completedAt: "Completed", configRevision: "Config revision", requestCount: "Attempted requests", chargedCredits: "Charged credits", reservedCredits: "Reserved credits", itemCount: "Items", reason: "Reason", collectionJobId: "Collection job handle", recommendationJobId: "Recommendation job handle",
  queued: "Queued", collecting: "Collecting", recommending: "Recommending", completed: "Completed", partial: "Partial", skipped: "Skipped", failed: "Failed", paused: "Paused", uncertain: "Uncertain — check settlement", ready: "Ready", budget: "Budget", review: "Needs review",
};
export type AutomationText = typeof en;
const zh: AutomationText = {
  title: "发现自动化", settings: "自动化设置", enabled: "已启用", disabled: "未启用", unread: "未读通知",
  loading: "正在读取…", retry: "重试读取", close: "关闭", cancel: "取消预览", more: "加载更多", empty: "暂无记录。",
  login: "请登录后查看自动化；手动发现仍可使用。", missing: "当前服务端尚未支持自动化；手动发现仍可使用。",
  workerOff: "部署中的自动化 Worker 未开启，暂不能启用；仍可免费编辑未启用设置或暂停。",
  legacy: "请先在采集雷达设置中暂停旧版采集计划，不能同时启用两种计划。",
  manual: "打开为你推荐", serverOwned: "仅主动授权后启用；应用关闭时仍由服务端执行计划。保存不会立即运行任务。",
  readFree: "查看、轮询、历史及通知已读确认均免费，不会启动采集或 AI 任务。",
  style: "仅在主动请求预览时读取所选本地风格的简明规则，不发送原始样本，也不同步小程序。",
  enable: "启用计划", collect: "采集灵感", recommend: "推荐选题", notify: "应用内通知（非系统或微信推送）",
  frequency: "频率", daily: "每天", weekly: "每周", weekday: "星期（周一为 0）", time: "本地时间（HH:MM）", timezone: "计划 IANA 时区",
  zoneHint: "IANA 时区由服务端校验，仅影响计划时间，不影响预算重置。",
  maxRequestsPerRun: "每次最多采集请求", perRunCredits: "每次积分上限", dailyCredits: "UTC 每日积分上限", monthlyCredits: "UTC 每月积分上限",
  dailyRequests: "UTC 每日请求上限", monthlyRequests: "UTC 每月请求上限", topicLimit: "选题数量（1–8）",
  utc: "预算周期：UTC 自然日及 UTC 自然月，与计划时区无关。", usageHint: "用量包含有效积分预留及已尝试请求；上限是授权额度，不是价格。",
  stagesInvalid: "启用时至少选择一个阶段。", limitsInvalid: "请使用正数有限上限：每次 ≤ 每日 ≤ 每月，请求数为整数，选题数为 1–8。",
  scheduleInvalid: "请输入有效的 HH:MM 时间、IANA 时区及 0–6 的星期。", noDirection: "启用自动化前请先保存内容方向。",
  preview: "预览启用方案（免费）", saving: "正在处理…", saveDisabled: "保存未启用设置（免费）", confirm: "确认并保存计划",
  consent: "请核对下方服务端估算；确认即授权在上限内执行未来计划，不会立即运行。",
  collectionRequests: "预计每次采集请求", collectionCredits: "预计每次采集积分", recommendationCredits: "预计每次推荐积分", maxCredits: "预计每次最高积分", balance: "当前余额", expires: "预览到期时间", directionRevision: "方向版本", revision: "设置版本",
  stale: "内容方向已变化，输入已保留，请按当前方向重新预览。", expired: "预览已过期，请取消后重新预览。", overBudget: "服务端估算超过授权上限或余额，请取消并调整后重新预览。",
  conflict: "设置、方向或价格已变化，输入已保留。请核对最新状态并重新预览，不要复用旧预览。", creditsError: "积分不足，输入已保留；请核对余额后重新预览。", serviceError: "自动化服务暂不可用，输入已保留。可重试读取或稍后重新预览。", invalid: "服务端拒绝了当前设置，请检查时间、上限及方向；输入已保留。", error: "请求失败，输入及记录已保留，请主动重试。",
  pause: "暂停自动化（免费）", pauseHint: "暂停会阻止新阶段；已受理工作继续观察并结算，不会盲目重提。",
  nextRun: "下次计划时间", lastRun: "上次运行", none: "未安排", usage: "UTC 预算用量", dayCredits: "当日积分", monthCredits: "当月积分", dayRequests: "当日请求", monthRequests: "当月请求",
  history: "运行历史", detail: "运行详情", notices: "应用内通知", read: "标为已读", readDone: "已读", open: "打开", openRun: "查看运行",
  scheduledAt: "计划时间", startedAt: "开始时间", completedAt: "完成时间", configRevision: "设置版本", requestCount: "已尝试请求", chargedCredits: "已扣积分", reservedCredits: "预留积分", itemCount: "条目数", reason: "原因", collectionJobId: "采集任务标识", recommendationJobId: "推荐任务标识",
  queued: "排队中", collecting: "采集中", recommending: "推荐中", completed: "已完成", partial: "部分完成", skipped: "已跳过", failed: "失败", paused: "已暂停", uncertain: "状态不确定，请检查结算", ready: "推荐就绪", budget: "预算提示", review: "需重新确认",
};
export const automationText = (language?: string): AutomationText => language?.toLowerCase().startsWith("zh") ? zh : en;
export function useAutomationText() { const { i18n } = useTranslation(); return automationText(i18n.language); }
export function automationError(error: unknown, tx: AutomationText): string {
  if (error instanceof CloudError) {
    if (error.status === 404) return tx.missing;
    if (error.status === 409) return tx.conflict;
    if (error.status === 402) return tx.creditsError;
    if (error.status === 503) return tx.serviceError;
    if (error.kind === "login") return tx.login;
    if (error.kind === "invalid") return tx.invalid;
    if (error.kind === "engine" || error.kind === "server") return tx.serviceError;
  }
  return tx.error;
}
