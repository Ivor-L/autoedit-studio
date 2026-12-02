import { useTranslation } from "react-i18next";
import { CloudError } from "./cloud";
import type { CalendarStatus } from "./calendar";

const en = {
  dropCancel: "Release outside the calendar to cancel this schedule", cancelled: "Schedule cancelled", productionDetails: "Production details", projectDetails: "Work",
  previousWeek: "Previous week", nextWeek: "Next week", previousMonth: "Previous month", nextMonth: "Next month",
  title: "Content calendar", month: "Month", week: "Week", today: "Today", previous: "Previous", next: "Next",
  add: "Add a topic", plan: "Plan with Agent", refresh: "Refresh", loading: "Loading calendar…", retry: "Retry", login: "Sign in to view your calendar. Manual works remain available.",
  unavailable: "Calendar is unavailable on this server. Your works and ideas are unchanged.",
  workerOff: "Automatic production is off on this server. Manual generation may still be available with a supported preset and explicit confirmation.",
  timezone: "Timezone (IANA)",
  selected: "Selected date", ideas: "Works and recommendations", ideasHint: "Drag a work or recommendation into a date.", search: "Search works and recommendations", emptyIdeas: "No matching works or recommendations.",
  newIdea: "Add a work", ideaPlaceholder: "A question, observation or topic…", saveIdea: "Save work", savedTopic: "Recommended topic", project: "My work", scheduled: "Scheduled",
  emptyDay: "No topics planned", empty: "No content planned in this period.", drop: "Drop a work or recommendation here", targetDate: "Planned publication date", targetTime: "Planned publication time", entryTitle: "Topic", platform: "Platform", notes: "Notes", locked: "Keep this arrangement", lockedHint: "Agent only proposes additions to empty days. Confirmed arrangements are never overwritten.",
  edit: "Edit schedule", create: "Create schedule", save: "Save schedule", saving: "Saving…", close: "Close", cancel: "Cancel", remove: "Cancel schedule", removeConfirm: "Confirm cancellation", removeHint: "The underlying idea, work and accepted production records are kept.",
  invalid: "Check the topic, date/time, timezone and positive credit limits (per item ≤ daily ≤ monthly).", conflict: "This schedule changed elsewhere. Your input is kept. Close and refresh before trying again.",
  failed: "The request failed. Your input is kept.", interrupted: "The response was interrupted. Retry with this same request; do not create another schedule. Inputs are locked until the outcome is known.",
  productionUnavailable: "Calendar video generation is unavailable with the current server configuration. No new production is submitted or charged. Existing presenter tasks can still be linked.", estimate: "Review video estimate…", estimateTitle: "Video cost estimate — not authorization", estimatedTotal: "Estimated credits (not a guaranteed maximum)", productionBlocked: "Generation unavailable",
  budgetExceeded: "The item or account credit limit is reached, including active reservations. No new stage was submitted.", consentChanged: "The authorized source, direction, voice, settings or price changed. Review a new quote before continuing.",
  recoveryUnavailable: "Request recovery storage is unavailable. No new request was sent. Restore local storage before continuing.",
  savingOnly: "Saving a manual schedule does not generate or charge anything.", auto: "Generate missing video automatically", autoHint: "Separate authorization. Produces a cloud presenter video for review, not a published post or local edit. Accepted work may finish after cancellation.",
  supportedPreset: "Photo avatars with a bound voice only. Video avatars and legacy external workflows are not supported for capped calendar generation.", unsupportedAvatar: "unsupported video avatar", durationHint: "This is a hard audio limit. If generated speech is longer, later video stages stop instead of charging beyond your authorization.", reserveNow: "Confirming reserves the quoted maximum for script and presenter stages. No second presenter charge is added. Unused confirmed credit is returned once; unknown submission outcomes keep their hold until checked.", reserveLater: "Saving authorizes only this frozen preset; no credits are reserved now. On-time production rechecks the quote and account limits before reserving. Changed sources, settings or prices require review.",
  production: "Cloud production preset", configure: "Configure video production", avatar: "Presenter avatar", chooseAvatar: "Choose a photo avatar with a bound voice", voiceMissing: "An avatar with its own voice is required.",
  loadingAvatars: "Loading avatars…", noAvatars: "No avatars yet.", avatarUnavailable: "Choose an available photo avatar with a bound voice.", avatarNeedsVoice: "Voice required", avatarNeedsPhoto: "Photo required",
  authorizationDetails: "Authorization details", hoursBefore: "hours before publication",
  language: "Spoken language", languages: ["Mandarin", "Cantonese"], duration: "Maximum audio duration (seconds)", requirement: "Production requirements", lead: "Start this many hours before publication", maxCredits: "Maximum credits per item", dailyCredits: "UTC-day credit limit", monthlyCredits: "UTC-month credit limit", budgetHint: "Limits apply to calendar production across this account, including reservations. Timezone changes do not reset UTC budgets.",
  preview: "Review production quote", previewTitle: "Authorize cloud video production", total: "Maximum quoted credits", scriptCredits: "Script stage", videoCredits: "Presenter stage", balance: "Available balance", expires: "Quote expires", confirmAuto: "Authorize and save", produce: "Generate video now…", confirmProduce: "Confirm and generate", saveFirst: "Save changed settings before generating manually.",
  reviewOnly: "Video completion means ready for review, not published.", productionAt: "Production starts", openProject: "Open production work", video: "Preview video", reason: "Needs attention", reauthorize: "Moving an automatic entry disables automatic production until its new timing is reviewed.",
  start: "Start date", days: "Days to plan", perWeek: "Topics per week", weekdays: "Allowed weekdays", instruction: "Planning preferences", planHint: "Agent uses your confirmed direction and existing owned ideas/topics. Only empty days are proposed. No video authorization is implied.",
  quotePlan: "Get planning quote", confirmPlanCost: "Confirm AI planning", planRunning: "Planning… Observation does not submit another job.", resume: "Resume observation", draft: "Review proposed schedule", apply: "Confirm and add to calendar", discard: "Discard draft", noDraft: "No usable proposals. Add more material or adjust your planning preferences.", noDirection: "Save a content direction before asking Agent to plan.",
  incomplete: "Observation paused. Reopen or resume to check the same job; no new AI request was submitted.", expired: "This quote expired. Cancel and request a new quote.", insufficient: "Insufficient balance or quoted cost above your limit. No production can start.",
  statuses: { planned: "Planned", generating: "Generating", ready: "Ready for review", failed: "Failed", blocked: "Needs review", uncertain: "Outcome needs checking" } as Record<CalendarStatus, string>,
  weekdaysShort: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
};
export type CalendarText = typeof en;
const zh: CalendarText = {
  dropCancel: "松开取消这条排期", cancelled: "已取消排期", productionDetails: "生产信息", projectDetails: "作品",
  previousWeek: "上周", nextWeek: "下周", previousMonth: "上月", nextMonth: "下月",
  title: "日历排期", month: "月", week: "周", today: "今天", previous: "上一期", next: "下一期",
  add: "添加选题", plan: "让 Agent 规划", refresh: "刷新", loading: "正在读取排期…", retry: "重试", login: "请登录后查看日历，手动作品仍可使用。", unavailable: "当前服务暂不支持日历排期，已有作品与灵感不会受影响。",
  workerOff: "服务端自动补产已关闭；支持的预设仍可在明确确认后手动生成。", timezone: "时区（IANA）",
  selected: "选中日期", ideas: "作品与推荐", ideasHint: "将作品或推荐选题拖入日期。", search: "搜索作品和推荐", emptyIdeas: "没有匹配的作品或推荐选题。",
  newIdea: "添加作品", ideaPlaceholder: "一个问题、观察，或想讲的话题…", saveIdea: "保存作品", savedTopic: "推荐选题", project: "我的作品", scheduled: "已排期",
  emptyDay: "这天还没有安排", empty: "这段时间还没有排期。", drop: "把作品或推荐选题拖到这里", targetDate: "计划发布日期", targetTime: "计划发布时间", entryTitle: "选题", platform: "目标平台", notes: "备注", locked: "保留这条安排", lockedHint: "Agent 只向空白日期提出建议，不会覆盖已确认安排。",
  edit: "编辑排期", create: "添加排期", save: "保存排期", saving: "正在保存…", close: "关闭", cancel: "取消", remove: "取消这条排期", removeConfirm: "确认取消排期", removeHint: "原灵感、作品和已接收的生产记录会保留。",
  invalid: "请检查选题、日期时间、时区和正整数积分上限（单条 ≤ 每日 ≤ 每月）。", conflict: "排期已在其他位置更新，你的输入仍保留。请关闭并刷新后重试。", failed: "请求未完成，输入已保留。", interrupted: "响应中断，请用同一请求重试，不要另建排期。确认结果前暂时锁定输入。",
  productionUnavailable: "当前服务配置暂不支持日历视频生产，不会提交新生产或扣费，仍可关联已有数字人任务。", estimate: "查看视频费用估算…", estimateTitle: "视频费用估算（非生产授权）", estimatedTotal: "估算积分（非保证上限）", productionBlocked: "暂不可生成",
  budgetExceeded: "单条或账号积分上限不足（含进行中预占），未提交新阶段。", consentChanged: "授权对应的来源、方向、声音、设置或价格已变化，请重新查看报价并确认。",
  recoveryUnavailable: "请求恢复存储不可用，未发送新请求。请恢复本地存储后继续。",
  savingOnly: "保存手动排期不会生成内容或扣费。", auto: "未成片时自动补产", autoHint: "需要单独授权。产出云端数字人口播视频，待审核；不会自动发布，也不代表关机后能执行本机剪辑。取消后已接收的任务仍可能完成。",
  supportedPreset: "封顶日历生产仅支持已绑定声音的照片形象，暂不支持视频形象或旧外部整包工作流。", unsupportedAvatar: "暂不支持视频形象", durationHint: "这是音频硬上限。生成语音超时将停止后续视频阶段，不会超出授权继续扣费。", reserveNow: "确认后预占文案与口播报价上限，不再额外收取第二笔口播费用。确认未用额度只退回一次；提交结果未知时保留预占，核对前不重发。", reserveLater: "保存只授权当前冻结预设，此时不预占积分。到期启动前会重新检查报价与账号上限；来源、设置或价格变化后需重新确认。",
  production: "云端生产预设", configure: "配置视频生产", avatar: "数字人形象", chooseAvatar: "选择已绑定声音的照片形象", voiceMissing: "需要选择已绑定声音的形象。", loadingAvatars: "正在读取形象…", noAvatars: "暂无数字人形象。", avatarUnavailable: "请选择可用且已绑定声音的照片形象。", avatarNeedsVoice: "未绑定声音", avatarNeedsPhoto: "缺少照片", authorizationDetails: "授权详情", hoursBefore: "小时前", language: "口播语言", languages: ["普通话", "粤语"], duration: "音频最高时长（秒）", requirement: "制作要求", lead: "提前多少小时开始生产", maxCredits: "单条最高积分", dailyCredits: "UTC 每日积分上限", monthlyCredits: "UTC 每月积分上限", budgetHint: "限制适用于本账号的日历生产并计入预占费用；切换时区不会重置 UTC 预算。",
  preview: "查看生产报价", previewTitle: "授权云端视频生产", total: "本次报价最高积分", scriptCredits: "文案阶段", videoCredits: "口播阶段", balance: "可用余额", expires: "报价有效期至", confirmAuto: "授权并保存", produce: "立即生成视频…", confirmProduce: "确认并生成", saveFirst: "请先保存已修改的设置，再手动生成。",
  reviewOnly: "视频完成表示待审核，不表示已经发布。", productionAt: "生产启动时间", openProject: "打开生产作品", video: "预览视频", reason: "待处理原因", reauthorize: "自动排期改期后会关闭自动补产，需要重新确认时间与授权。",
  start: "开始日期", days: "规划天数", perWeek: "每周几条", weekdays: "允许安排的星期", instruction: "排期偏好", planHint: "使用已确认的定位与已有灵感、选题，只向空白日期提出草案；确认日历不等于授权视频生产。", quotePlan: "获取规划报价", confirmPlanCost: "确认 AI 规划", planRunning: "正在规划，查看进度不会重新提交任务。", resume: "继续查看进度", draft: "检查排期草案", apply: "确认并加入日历", discard: "放弃草案", noDraft: "没有可用建议，请补充素材或调整排期偏好。", noDirection: "请先保存内容方向，再让 Agent 规划。", incomplete: "查看进度已暂停。可重开或继续查看同一任务，没有重新调用 AI。", expired: "报价已过期，请取消后重新获取。", insufficient: "余额不足或报价超过授权上限，无法启动生产。",
  statuses: { planned: "已排期", generating: "生成中", ready: "待审核", failed: "生成失败", blocked: "需要检查", uncertain: "结果待核对" }, weekdaysShort: ["周一", "周二", "周三", "周四", "周五", "周六", "周日"],
};
export const calendarText = (language: string | undefined): CalendarText => (language ?? "en").startsWith("zh") ? zh : en;
export function useCalendarText() { const { i18n } = useTranslation(); return { tx: calendarText(i18n.language), locale: (i18n.language ?? "en").startsWith("zh") ? "zh-CN" : "en" }; }
export function calendarError(error: unknown, tx: CalendarText): string {
  if (error instanceof CloudError) {
    if (error.code === "CALENDAR_BUDGET") return tx.budgetExceeded;
    if (["CALENDAR_CONSENT_CHANGED", "CALENDAR_PREVIEW_STALE", "CALENDAR_DIRECTION_STALE"].includes(error.code)) return tx.consentChanged;
    if (error.code === "CALENDAR_AVATAR_UNSUPPORTED") return tx.supportedPreset;
    if (["CALENDAR_DIRECT_CONFIG_REQUIRED", "CALENDAR_DIRECT_CONFIG_INVALID", "CALENDAR_PROVIDER_UNAVAILABLE", "CALENDAR_SCRIPT_PROVIDER_UNAVAILABLE", "CALENDAR_MERGE_UNAVAILABLE", "CALENDAR_CALLBACK_UNAVAILABLE"].includes(error.code)) return tx.productionUnavailable;
    if (error.status === 401 || error.status === 403) return tx.login;
    if (error.status === 404) return tx.unavailable;
    if (error.status === 409) return tx.conflict;
    if (error.status === 402) return tx.insufficient;
    return error.message || tx.failed;
  }
  return error instanceof Error ? error.message : tx.failed;
}
