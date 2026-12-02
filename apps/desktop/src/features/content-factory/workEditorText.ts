import { useTranslation } from "react-i18next";

const text = {
  en: {
    form: "Input", output: "Output", noOutput: "No output yet", topicGenerate: "Generate topic",
    settings: "Writing settings", requirementsSet: "Requirements added", optional: "Optional requirements",
    draft: "Draft", emptyBody: "Write your script…",
    materials: "Add facts or materials (optional)",
    rewrite: "Rewrite script", writing: "Writing…", discussion: "AI discussion",
  },
  zh: {
    form: "设置", output: "产出", noOutput: "暂无产出", topicGenerate: "生成选题",
    settings: "写作设置", requirementsSet: "已添加要求", optional: "可补充要求",
    draft: "草稿", emptyBody: "输入文案…",
    materials: "补充事实或素材（可选）",
    rewrite: "重写文案", writing: "正在写作…", discussion: "AI 讨论",
  },
};

export function useWorkEditorText() {
  const { i18n } = useTranslation();
  return text[i18n.language.startsWith("zh") ? "zh" : "en"];
}
