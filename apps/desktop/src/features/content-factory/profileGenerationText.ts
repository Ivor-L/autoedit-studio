import { useTranslation } from "react-i18next";
const en = {
  loading: "Generating profile…", noResult: "No profile result yet.", generate: "Generate profile",
  memory: "Experience memory", title: "Profile generation", regenerate: "Regenerate", retry: "Retry", recharge: "Top up", observe: "Check status", edit: "Edit", remove: "Remove", save: "Save", cancel: "Cancel", inferred: "Inferred", grounded: "From homepage", differentiation: "Differentiation", pains: "Audience pains", interests: "Audience interests", openings: "Opening templates", rhythm: "Rhythm", signatures: "Signatures", compliance: "Compliance", pillars: "Content pillars", sources: "Discovery sources", keywords: "Keywords", creators: "Creator search terms", platformNotes: "Platform notes", homepageStyle: "Distill a style from homepage works", styleSubmitted: "Style distillation submitted", generating: "Profile generation in progress. Recommendations will be available when source collection finishes.",
  status: { queued: "Queued", processing: "Generating", completed: "Generated", failed: "Generation failed", credits: "Insufficient credits", cancelled: "Cancelled", uncertain: "Awaiting confirmation" },
  stages: { homepage: "Collect homepage", asr: "Transcribe", plan: "Generate profile", suggest: "Suggest sources", collect: "Collect material" },
};
const zh: typeof en = {
  loading: "画像生成中…", noResult: "暂无画像结果", generate: "生成画像",
  memory: "经验记忆", title: "画像生成", regenerate: "重新生成", retry: "重试", recharge: "充值", observe: "查询状态", edit: "修改", remove: "删除", save: "保存", cancel: "取消", inferred: "推断", grounded: "从主页分析", differentiation: "差异化", pains: "受众痛点", interests: "受众兴趣", openings: "开头模板", rhythm: "表达节奏", signatures: "标志表达", compliance: "合规底线", pillars: "内容支柱", sources: "推荐素材", keywords: "关键词", creators: "对标达人搜索词", platformNotes: "平台要点", homepageStyle: "用主页作品提炼写作风格", styleSubmitted: "已提交风格提炼", generating: "画像生成中，完成后自动有推荐素材。",
  status: { queued: "等待生成", processing: "生成中", completed: "已生成", failed: "生成失败", credits: "积分不足", cancelled: "已取消", uncertain: "待核对" },
  stages: { homepage: "采集主页", asr: "转写", plan: "生成画像", suggest: "推荐关键词", collect: "采集素材" },
};
export function useProfileGenerationText() { const { i18n } = useTranslation(); return i18n.language.startsWith("zh") ? zh : en; }
