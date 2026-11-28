import { useTranslation } from "react-i18next";

const en = {
  library: "Topic library", latest: "Latest", saved: "Saved", dismissed: "Dismissed", selected: "Selected",
  libraryHint: "Across all batches. Viewing, paging and feedback are free; no model runs.",
  loading: "Loading saved topics…", empty: "No topics in this view yet.", more: "Load more", retry: "Retry",
  dismissTitle: "Dismiss this topic?", reason: "Reason (optional)", noReason: "Choose a reason",
  off_direction: "Off direction", already_covered: "Already covered", too_difficult: "Too difficult",
  missing_resources: "Missing resources", unsupported_stance: "I cannot support this stance", other: "Other",
  otherText: "Other reason (optional, up to 200 characters)", feedbackReason: "Dismissal reason",
  feedbackHint: "Only off-direction feedback can exclude an irrelevant source. Difficulty, resources and stance guide future angles, not source blocking.",
  confirmDismiss: "Dismiss with reason", skipReason: "Dismiss without a reason",
  reangle: "Get another angle", original: "Original angle — unchanged", instruction: "What should be different? (optional, up to 1,000 characters)",
  count: "Number of alternatives", quote: "Get angle quote…", quoteTitle: "Confirm alternative angles",
  reangleHint: "Uses the original frozen sources, not new collection. Your original recommendation and project stay unchanged. Each new angle can become an independent project.",
  stale: "This topic does not match the current direction revision. Refresh regular recommendations and select a current topic before requesting another angle.",
  conflict: "The topic or direction changed. Cancel this quote, refresh regular recommendations and select a current topic; do not retry an old quote.",
  alternatives: "Cached alternative angles — viewing is free", noAlternatives: "No alternatives returned. Check the server’s settlement before requesting again.",
  cachedError: "Cached alternatives could not be loaded. Retry viewing; this will not run a new job.",
};
export type DiscoveryPhase2Text = typeof en;
const zh: DiscoveryPhase2Text = {
  library: "选题库", latest: "最新推荐", saved: "已收藏", dismissed: "已忽略", selected: "已选用",
  libraryHint: "跨批次保留；查看、翻页和反馈免费，不会调用模型。",
  loading: "正在读取已保存选题…", empty: "此分类暂无选题。", more: "加载更多", retry: "重试",
  dismissTitle: "忽略这个选题？", reason: "原因（可选）", noReason: "选择原因",
  off_direction: "偏离方向", already_covered: "已经讲过", too_difficult: "制作太难",
  missing_resources: "缺少资源", unsupported_stance: "不认同或无法支持该立场", other: "其他",
  otherText: "其他原因（可选，最多 200 字）", feedbackReason: "忽略原因",
  feedbackHint: "仅「偏离方向」可排除无关素材；难度、资源和立场只用于调整后续角度，不会封禁整个来源。",
  confirmDismiss: "带原因忽略", skipReason: "不填原因，直接忽略",
  reangle: "换个角度", original: "原角度（保持不变）", instruction: "希望如何调整？（可选，最多 1000 字）",
  count: "备选角度数量", quote: "获取角度报价…", quoteTitle: "确认生成备选角度",
  reangleHint: "仅使用原选题已冻结的素材，不重新采集；原推荐和项目保持不变，每个新角度均可独立创建项目。",
  stale: "此选题与当前方向版本不一致。请先刷新常规推荐并选择当前版本选题，再获取新角度。",
  conflict: "选题或方向已变化。请取消报价，刷新常规推荐并选择当前版本选题，不要重试旧报价。",
  alternatives: "已缓存的备选角度 — 查看免费", noAlternatives: "未返回备选角度，请先检查服务端结算，再决定是否重新请求。",
  cachedError: "暂时无法读取缓存角度。可重试查看，不会启动新任务。",
};
export const discoveryPhase2Text = (language?: string): DiscoveryPhase2Text => language?.toLowerCase().startsWith("zh") ? zh : en;
export function useDiscoveryPhase2Text() { const { i18n } = useTranslation(); return discoveryPhase2Text(i18n.language); }
