// Autoedit product strings. Kept outside the shared i18n catalogs on purpose: every upstream
// locale must mirror the English catalog, and keeping our copy here keeps upstream merges small.
import { useTranslation } from "react-i18next";

const zh = {
  navEdit: "智能剪辑",
  navPresets: "预设",
  navJobs: "任务",
  navChat: "对话",
  navLabel: "剪辑工作台",
  editTitle: "智能剪辑",
  editDesc: "上传口播视频，选一个剪辑预设，自动生成成片和剪映草稿。",
  stepVideo: "1 · 口播视频",
  stepVideoHint: "拖入视频，或点击选择（mp4 / mov）",
  stepPreset: "2 · 剪辑预设",
  stepStart: "3 · 开始",
  start: "开始剪辑",
  engineMissing: "剪辑引擎还没接入（下一步）。现在可以先在「对话」里让助手剪。",
  outputs: "产出：成片 MP4 ＋ 剪映草稿（可在剪映里继续编辑）",
  presetsTitle: "预设",
  presetsDesc: "预设决定字体、配色、字幕、组件用法、剪映导出和音效规则。可以从参考视频或链接提炼新预设。",
  official: "官方",
  extract: "从视频 / 链接提炼预设",
  extractHint: "上传参考视频或贴小红书 / 抖音 / B 站链接，自动拆解风格，生成预设草稿供你审阅。",
  jobsTitle: "任务",
  jobsDesc: "剪辑、导出、提炼预设都在这里排队，可查看进度、日志和产出。",
  jobsEmpty: "还没有任务",
  comingSoon: "即将接入",
};

const en: typeof zh = {
  navEdit: "Smart edit",
  navPresets: "Presets",
  navJobs: "Jobs",
  navChat: "Chat",
  navLabel: "Editing workspace",
  editTitle: "Smart edit",
  editDesc: "Upload a talking-head video, pick a preset, and get a finished cut plus a JianYing draft.",
  stepVideo: "1 · Video",
  stepVideoHint: "Drop a video or click to choose (mp4 / mov)",
  stepPreset: "2 · Preset",
  stepStart: "3 · Start",
  start: "Start editing",
  engineMissing: "The editing engine is not connected yet (next step). Use Chat to ask the assistant meanwhile.",
  outputs: "Outputs: final MP4 + JianYing draft (editable in JianYing)",
  presetsTitle: "Presets",
  presetsDesc: "A preset sets fonts, colors, captions, component rules, JianYing export and sound effects.",
  official: "Official",
  extract: "Extract a preset from a video or link",
  extractHint: "Upload a reference video or paste a link; the style is analysed into a draft preset for review.",
  jobsTitle: "Jobs",
  jobsDesc: "Edits, exports and preset extractions queue here with progress, logs and outputs.",
  jobsEmpty: "No jobs yet",
  comingSoon: "Coming soon",
};

export type AutoeditText = typeof zh;

export function useAutoeditText(): AutoeditText {
  const { i18n } = useTranslation();
  return (i18n.language ?? "").toLowerCase().startsWith("zh") ? zh : en;
}

export const OFFICIAL_PRESETS = [
  {
    id: "default",
    zh: { name: "小Lin说 · 财经讲解", desc: "无衬线粗体、深色卡片、金色重点；人物常缩进小窗，图表 / 原文 / 因果链讲清楚复杂事。" },
    en: { name: "Explainer · Finance", desc: "Bold sans, dark cards, gold accents; presenter often in a corner window." },
    tags: ["财经", "科技", "新闻解读"],
  },
  {
    id: "serif",
    zh: { name: "衬线审美 · 生活方式", desc: "思源宋体、白黑红；人物一直在画，衬线大字叠在周围或压在身后，分点序号头。" },
    en: { name: "Serif · Lifestyle", desc: "Song serif, white/black/red; presenter stays on screen with serif words around or behind." },
    tags: ["美业", "生活方式", "个人观点"],
  },
] as const;
