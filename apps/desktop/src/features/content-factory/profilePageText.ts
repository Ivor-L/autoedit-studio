import { useTranslation } from "react-i18next";
const en = {
  title: "Profiles", description: "Manage your positioning, audience and writing style for each kind of content.",
  current: "Currently using", active: "Current profile", currentHint: "Viewing and editing never switches the active profile.",
  create: "New profile", mine: "My profiles", edit: "View / edit", use: "Switch profile", selected: "In use",
  noDirection: "Add a direction to describe what you create.", noAudience: "Audience not set", audience: "Audience",
  style: "Writing style", noStyle: "Not selected", platforms: "Platforms", empty: "No profiles yet", signIn: "Sign in to manage profiles.",
  retry: "Retry", limit: "Maximum 5 profiles", switched: "Profile switched", default: "Default",
};
const zh: typeof en = {
  title: "画像", description: "管理你的定位、受众与写作风格，为不同内容选择合适的创作身份。",
  current: "当前使用", active: "当前画像", currentHint: "查看和编辑不会切换当前画像。",
  create: "新建画像", mine: "我的画像", edit: "查看 / 编辑", use: "切换画像", selected: "使用中",
  noDirection: "添加创作方向，说明你想做什么内容。", noAudience: "尚未设置受众", audience: "受众",
  style: "写作风格", noStyle: "未选择", platforms: "平台", empty: "还没有画像", signIn: "登录后管理画像。",
  retry: "重试", limit: "最多 5 个画像", switched: "已切换画像", default: "默认",
};
export const profilePageText = (language: string) => language.startsWith("zh") ? zh : en;
export function useProfilePageText() { const { i18n } = useTranslation(); return profilePageText(i18n.language); }
