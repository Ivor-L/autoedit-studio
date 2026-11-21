// Primary navigation for the editing workspace, shown at the top of the left sidebar.
import { useMemo, type ComponentType } from "react";
import { useTranslation } from "react-i18next";
import type { PluginSummary } from "@pi-desktop/shared";
import { IconFolder, IconPalette, IconPlug, IconSparkles } from "../../components/icons";
import { api } from "../../lib/api";
import { useAppStore } from "../../stores/app-store";
import { openDraftHome } from "./draftHome";
import { NexCutWordmark } from "./NexCutWordmark";
import { useAutoeditText } from "./text";
import "./autoedit.css";

export type AutoeditPage = "edit" | "presets" | "materials";
type NavPage = AutoeditPage;

const ITEMS: { page: NavPage; label: "navEdit" | "navPresets" | "navMaterials"; icon: ComponentType<{ size?: number; "aria-hidden"?: boolean }> }[] = [
  { page: "edit", label: "navEdit", icon: IconSparkles },
  { page: "presets", label: "navPresets", icon: IconPalette },
  { page: "materials", label: "navMaterials", icon: IconFolder },
];

/** Resolve localized panel titles, falling back to the plugin name. */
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

/** Keep enabled plugin panels directly reachable from the workspace navigation. */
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
          className="sidebar-primary-item"
          data-nav={`plugin-${p.id}`}
          onClick={() => void api.openPluginPanel(p.id)}
        >
          <IconPlug size={15} aria-hidden />
          <span className="sidebar-primary-label">{panelTitle(p, lang)}</span>
        </button>
      ))}
    </div>
  );
}

export function AutoeditBrand() {
  return (
    <button type="button" className="autoedit-brand" data-nav="autoedit-brand" aria-label="NexCut" onClick={() => openDraftHome()}>
      <NexCutWordmark height={17} />
    </button>
  );
}

export function AutoeditNav({ page, onNavigate }: { page: string; onNavigate: (page: NavPage) => void }) {
  const tx = useAutoeditText();
  const isActive = (target: NavPage) => page === target;
  return (
    <div className="autoedit-nav" role="group" aria-label={tx.navLabel}>
      {ITEMS.map(({ page: target, label, icon: Icon }) => (
        <button
          key={target}
          type="button"
          className={`sidebar-primary-item ${isActive(target) ? "active" : ""}`}
          aria-current={isActive(target) ? "page" : undefined}
          data-nav={`autoedit-${target}`}
          onClick={() => onNavigate(target)}
        >
          <Icon size={15} aria-hidden />
          <span className="sidebar-primary-label">{tx[label]}</span>
        </button>
      ))}
      <PluginPanelLinks />
    </div>
  );
}
