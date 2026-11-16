// Primary navigation for the editing workspace, shown at the top of the left sidebar.
import { useMemo, type ComponentType } from "react";
import { useTranslation } from "react-i18next";
import type { PluginSummary } from "@pi-desktop/shared";
import { IconFolder, IconNewSession, IconPalette, IconPlug, IconSparkles } from "../../components/icons";
import { api } from "../../lib/api";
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

/** 插件面板标题：按当前语言取 ui.title（可能是多语言对象），没有就用插件名。 */
function panelTitle(p: PluginSummary, lang: string): string {
  const title = p.ui?.title;
  if (typeof title === "string" && title) return title;
  if (title && typeof title === "object") {
    const map = title as Record<string, string>;
    const key = Object.keys(map).find((k) => k === lang) ?? Object.keys(map).find((k) => lang.startsWith(k.split("-")[0]));
    if (key && map[key]) return map[key];
  }
  return p.name;
}

/** 装好的、带面板的插件（如微信 BOT）：原版只能用 Alt+Space 启动器打开，这里在导航下面直接给入口。 */
function PluginPanelLinks() {
  const { i18n } = useTranslation();
  const plugins = useAppStore((s) => s.plugins);
  const lang = i18n.resolvedLanguage ?? i18n.language ?? "en";
  const panels = useMemo(
    () => (plugins ?? []).filter((p) => p.enabled && p.status === "ready" && p.ui?.panel),
    [plugins],
  );
  if (!panels.length) return null;
  return (
    <div className="autoedit-nav-plugins">
      {panels.map((p) => (
        <button
          key={p.id}
          type="button"
          className="autoedit-nav-item"
          data-nav={`plugin-${p.id}`}
          onClick={() => void api.openPluginPanel(p.id)}
        >
          <IconPlug size={15} aria-hidden />
          <span>{panelTitle(p, lang)}</span>
        </button>
      ))}
    </div>
  );
}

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
      <PluginPanelLinks />
    </nav>
  );
}
