import { useTranslation } from "react-i18next";

const en = {
  create: "New profile", edit: "Edit profile", view: "View profile", hint: "A few choices at a time. Only name and direction are required.",
  steps: ["Basics", "Social links", "Intent", "Preferences"],
  stepHints: ["One creative identity can work across platforms.", "Links are optional. You can skip this step.", "What would you like to create, and why?", "Choose a voice and tell us what to avoid."],
  name: "Profile name", namePlaceholder: "e.g. Everyday science", direction: "Direction in one sentence", directionPlaceholder: "What do you make, and what makes it yours?",
  platforms: "Platforms", stage: "Account stage", newAccount: "New account", existing: "Existing account",
  audience: "Audience", style: "Writing style", noStyle: "Not selected", format: "Content formats", tone: "Tone",
  styleHint: "Optional existing asset. Manage samples and styles in Assets.", stylesUnavailable: "Styles could not be loaded. Your current choice is preserved.",
  goal: "Goal", resources: "Why this direction / experience & resources", creativePreferences: "Content you like / reference creators (optional)", boundaries: "Boundaries (one per line)", custom: "Custom / existing value",
  formatHint: "Formats and tone are stored separately.",
  homepages: "Homepage links", homepage: "homepage", homepagePlaceholder: "https://…", noPlatforms: "No platforms selected. Go back to choose, or continue without links.",
  homepageHint: "Homepage works can be used by the server generation task.",
  required: "Enter a name and direction", limits: "Name: 100 characters. Each field or link: 2,000. Up to 30 boundaries and 8 new platform choices.",
  homepageInvalid: "Use HTTP or HTTPS links without login details (up to 2,000 characters).", stale: "Account, active profile or saved revision changed. Close and reopen before saving.",
  next: "Next", previous: "Back", skip: "Skip for now", finish: "Create profile", identity: "Identity", preferences: "Preferences", notSet: "Not set", goals: "Intent & goals",
  directCharge: "Creating starts server generation and charges configured credits.",
  inferred: "Inferred", switch: "Switch profile", selected: "In use", deleteHint: "Deleting this profile cannot be undone. Shared assets are kept.",
  platformOptions: [
    { value: "抖音", label: "Douyin" }, { value: "小红书", label: "RedNote" }, { value: "B站", label: "Bilibili" }, { value: "视频号", label: "WeChat Channels" },
    { value: "公众号", label: "WeChat Official" }, { value: "微博", label: "Weibo" }, { value: "知乎", label: "Zhihu" }, { value: "今日头条", label: "Toutiao" },
  ],
  goalOptions: [{ value: "涨粉", label: "Grow audience" }, { value: "变现", label: "Monetize" }, { value: "个人品牌", label: "Personal brand" }, { value: "引流私域", label: "Build community" }],
  formatOptions: [{ value: "图文", label: "Image posts" }, { value: "短视频", label: "Short video" }, { value: "中长视频", label: "Longer video" }, { value: "长文", label: "Articles" }],
  toneOptions: [{ value: "专业严谨", label: "Precise" }, { value: "轻松幽默", label: "Light & witty" }, { value: "亲切日常", label: "Conversational" }, { value: "犀利吐槽", label: "Sharp" }, { value: "治愈温暖", label: "Warm" }, { value: "干货实用", label: "Practical" }],
};
type Text = typeof en;
const zh: Text = {
  ...en,
  create: "新建画像", edit: "编辑画像", view: "查看画像", hint: "每次只填一点。仅画像名和方向必填。",
  steps: ["基础信息", "社媒链接", "运营意图", "偏好与红线"],
  stepHints: ["一个创作身份，可以跨多个平台使用。", "主页链接选填，也可以直接跳过。", "想做什么内容？希望获得什么？", "选择喜欢的调性，告诉我们不做什么。"],
  name: "画像名", namePlaceholder: "例如：生活里的科学", direction: "方向一句话", directionPlaceholder: "做什么内容？你的独特之处是什么？",
  platforms: "平台", stage: "起号状态", newAccount: "全新起号", existing: "已有账号", audience: "受众", style: "写作风格", noStyle: "暂不选择", format: "内容形式", tone: "期望调性",
  styleHint: "可选已有风格，样稿和风格在资产中管理。", stylesUnavailable: "暂时无法加载风格，已保留当前选择。",
  goal: "运营目标", resources: "为什么做这个／优势或独特经历", creativePreferences: "喜欢的内容／对标账号（选填）", boundaries: "红线（每行一条）", custom: "自定义 / 已有内容", formatHint: "内容形式和调性分别保存。",
  homepages: "主页链接", homepage: "主页链接", homepagePlaceholder: "https://…", noPlatforms: "尚未选择平台，可返回选择，或直接继续。", homepageHint: "主页作品可用于服务端画像生成。",
  required: "请填写画像名和方向", limits: "画像名最多 100 字，每项或链接最多 2000 字，红线最多 30 条，新选平台最多 8 个。",
  homepageInvalid: "请填写 HTTP 或 HTTPS 链接，不含登录信息，每条最多 2000 字。", stale: "账号、当前画像或已存版本已变化，请关闭后重新打开再保存。",
  next: "下一步", previous: "上一步", skip: "暂时跳过", finish: "创建画像", identity: "身份定位", preferences: "偏好与红线", notSet: "尚未设置", goals: "运营意图", directCharge: "创建后自动生成画像，按后台配置直接扣积分。", inferred: "推断", switch: "切换画像", selected: "使用中", deleteHint: "删除画像后无法恢复，共享资产会保留。",
  platformOptions: en.platformOptions.map(o => ({ ...o, label: o.value })), goalOptions: en.goalOptions.map(o => ({ ...o, label: o.value })), formatOptions: en.formatOptions.map(o => ({ ...o, label: o.value })), toneOptions: en.toneOptions.map(o => ({ ...o, label: o.value })),
};
export const profileEditorText = (language: string): Text => language.startsWith("zh") ? zh : en;
export function useProfileEditorText() { const { i18n } = useTranslation(); return profileEditorText(i18n.language); }
