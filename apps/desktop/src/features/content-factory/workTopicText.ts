import { useTranslation } from "react-i18next";
const text = {
  zh: { sentence: "这次想讲什么？", hint: "一句话就能开始。角度和结构可以在右侧和 AI 一起完善，不必先填完整简报。", placeholder: "例如：租房前，有哪些容易忽略的隐藏费用？", more: "补充角度、参考或已有信息（可选）", angle: "想从哪个角度讲（可选）", angleHelp: "让 AI 帮我找角度" },
  en: { sentence: "What do you want to talk about?", hint: "One sentence is enough. Shape the angle and structure with AI on the right; no full brief required.", placeholder: "For example: What hidden costs should you check before renting?", more: "Add an angle, reference or known facts (optional)", angle: "Your angle (optional)", angleHelp: "Explore angles with AI" },
};
export function useWorkTopicText() { const { i18n } = useTranslation(); return text[i18n.language.startsWith("zh") ? "zh" : "en"]; }
