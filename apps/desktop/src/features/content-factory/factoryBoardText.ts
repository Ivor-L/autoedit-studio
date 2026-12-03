import { useTranslation } from "react-i18next";
import type { BoardStage } from "./topicBoardModel";
import type { WorkStepStatus } from "./store";

const copy = {
  en: {
    filter: "Work type", recharge: "Top up", retry: "Retry", complete: "Mark complete", moveBack: "Move back", create: "Create Work", open: (title: string) => `Open details: ${title}`,
    idle: { topic: "Awaiting topic", script: "Awaiting script", presenter: "Awaiting presenter", edit: "Awaiting edit", cover: "Awaiting cover", publish: "Awaiting publication", source: "Awaiting source", production: "Awaiting production", completed: "Completed" },
    running: { topic: "Preparing topic", script: "Writing", presenter: "Generating presenter", edit: "Editing", cover: "Preparing cover", publish: "Publishing", source: "Preparing source", production: "Producing", completed: "Completed" },
    failed: { topic: "Topic failed", script: "Writing failed", presenter: "Presenter failed", edit: "Editing failed", cover: "Cover failed", publish: "Publication failed", source: "Source preparation failed", production: "Production failed", completed: "Completed" },
    waiting: { topic: "Topic needs input", script: "Writing needs input", presenter: "Presenter needs attention", edit: "Editing needs attention", cover: "Cover needs attention", publish: "Publication needs attention", source: "Source needs attention", production: "Production needs attention", completed: "Completed" },
  },
  zh: {
    filter: "作品类型", recharge: "充值", retry: "重试", complete: "标记完成", moveBack: "移回", create: "创建作品", open: (title: string) => `查看详情：${title}`,
    idle: { topic: "待确定选题", script: "待生产文案", presenter: "待生产口播", edit: "待剪辑", cover: "待制作封面", publish: "待发布", source: "待解析来源", production: "待生产", completed: "已完成" },
    running: { topic: "选题准备中", script: "文案创作中", presenter: "口播生成中", edit: "剪辑中", cover: "封面制作中", publish: "发布中", source: "来源解析中", production: "生产中", completed: "已完成" },
    failed: { topic: "选题失败", script: "文案创作失败", presenter: "口播生成失败", edit: "剪辑失败", cover: "封面制作失败", publish: "发布失败", source: "来源解析失败", production: "生产失败", completed: "已完成" },
    waiting: { topic: "选题待补充", script: "文案待补充", presenter: "口播待处理", edit: "剪辑待处理", cover: "封面待处理", publish: "发布待处理", source: "来源待处理", production: "生产待核对", completed: "已完成" },
  },
};
export function useFactoryBoardText() {
  const { i18n } = useTranslation(), tx = copy[i18n.language.startsWith("zh") ? "zh" : "en"];
  return { ...tx, stage: (stage: BoardStage, status: WorkStepStatus) => tx[status === "done" ? "idle" : status][stage] };
}
