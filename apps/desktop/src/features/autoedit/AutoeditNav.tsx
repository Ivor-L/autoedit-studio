// Primary navigation for the editing workspace, shown at the top of the left sidebar.
import type { ComponentType } from "react";
import { IconFolder, IconNewSession, IconPalette, IconSparkles } from "../../components/icons";
import { useAppStore } from "../../stores/app-store";
import { openDraftHome } from "./draftHome";
import { NexCutWordmark } from "./NexCutWordmark";
import { useAutoeditText } from "./text";
import "./autoedit.css";

export type AutoeditPage = "edit" | "presets" | "materials";
type NavPage = AutoeditPage | "chat";

const ITEMS: { page: NavPage; label: "navNewTask" | "navEdit" | "navPresets" | "navMaterials"; icon: ComponentType<{ size?: number; "aria-hidden"?: boolean }> }[] = [
  { page: "chat", label: "navNewTask", icon: IconNewSession },
  { page: "edit", label: "navEdit", icon: IconSparkles },
  { page: "presets", label: "navPresets", icon: IconPalette },
  { page: "materials", label: "navMaterials", icon: IconFolder },
];

export function AutoeditNav({ page, onNavigate }: { page: string; onNavigate: (page: NavPage) => void }) {
  const tx = useAutoeditText();
  // 「新建任务」只在还没发消息的空白首页时算选中；打开某个已有会话时它不亮。
  const drafting = useAppStore((s) => s.page === "chat" && !s.activeSessionId);
  const isActive = (target: NavPage) => (target === "chat" ? drafting : page === target);
  return (
    <nav className="autoedit-nav" aria-label={tx.navLabel}>
      <button type="button" className="autoedit-brand" data-nav="autoedit-brand" aria-label="NexCut" onClick={() => openDraftHome()}>
        <NexCutWordmark height={17} />
      </button>
      {ITEMS.map(({ page: target, label, icon: Icon }) => (
        <button
          key={target}
          type="button"
          className={`autoedit-nav-item ${isActive(target) ? "active" : ""}`}
          aria-current={isActive(target) ? "page" : undefined}
          data-nav={`autoedit-${target}`}
          onClick={() => (target === "chat" ? openDraftHome() : onNavigate(target))}
        >
          <Icon size={15} aria-hidden />
          <span>{tx[label]}</span>
        </button>
      ))}
    </nav>
  );
}
