// Primary navigation for the editing workspace, shown at the top of the left sidebar.
import { useMemo, type ComponentType } from "react";
import { useTranslation } from "react-i18next";
import type { PluginSummary } from "@pi-desktop/shared";
import { IconFileText, IconFolder, IconMic, IconPalette, IconPencil, IconPerson, IconPlug, IconSparkles, IconVideo, IconZap } from "../../components/icons";
import { api } from "../../lib/api";
import { useAppStore } from "../../stores/app-store";
import { openDraftHome } from "./draftHome";
import { NexCutWordmark } from "./NexCutWordmark";
import { useAutoeditText, type AutoeditText } from "./text";
import "./autoedit.css";

/** Pages owned by the NexCut workspace: the content factory and the asset library. */
export type AutoeditPage =
  | "inspiration" | "scripts" | "presenter" | "edit" | "works"
  | "avatars" | "styles" | "presets" | "materials";
type NavPage = AutoeditPage;
type NavIcon = ComponentType<{ size?: number; "aria-hidden"?: boolean }>;
type NavLabel =
  | "navInspiration" | "navScripts" | "navPresenter" | "navEdit" | "navWorks"
  | "navAvatars" | "navStyles" | "navPresets" | "navMaterials";

/** Both groups stay expanded, so every page is one click from the sidebar. */
const GROUPS: { label: "navGroupFactory" | "navGroupAssets"; items: { page: NavPage; label: NavLabel; icon: NavIcon }[] }[] = [
  {
    label: "navGroupFactory",
    items: [
      { page: "inspiration", label: "navInspiration", icon: IconZap },
      { page: "scripts", label: "navScripts", icon: IconFileText },
      { page: "presenter", label: "navPresenter", icon: IconMic },
      { page: "edit", label: "navEdit", icon: IconSparkles },
      { page: "works", label: "navWorks", icon: IconVideo },
    ],
  },
  {
    label: "navGroupAssets",
    items: [
      { page: "avatars", label: "navAvatars", icon: IconPerson },
      { page: "styles", label: "navStyles", icon: IconPencil },
      { page: "presets", label: "navPresets", icon: IconPalette },
      { page: "materials", label: "navMaterials", icon: IconFolder },
    ],
  },
];

/** Every NexCut page, in sidebar order; the shell uses it to hide the work panel. */
export const AUTOEDIT_PAGES: readonly AutoeditPage[] = GROUPS.flatMap((group) => group.items.map((item) => item.page));

export function isAutoeditPage(page: string): page is AutoeditPage {
  return (AUTOEDIT_PAGES as readonly string[]).includes(page);
}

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

function NavGroup({ title, items, page, onNavigate, tx }: {
  title: string;
  items: { page: NavPage; label: NavLabel; icon: NavIcon }[];
  page: string;
  onNavigate: (page: NavPage) => void;
  tx: AutoeditText;
}) {
  return (
    <div className="autoedit-nav-group" role="group" aria-label={title}>
      <div className="autoedit-nav-group-title" aria-hidden>{title}</div>
      {items.map(({ page: target, label, icon: Icon }) => {
        const active = page === target;
        return (
          <button
            key={target}
            type="button"
            className={`sidebar-primary-item ${active ? "active" : ""}`}
            aria-current={active ? "page" : undefined}
            data-nav={`autoedit-${target}`}
            onClick={() => onNavigate(target)}
          >
            <Icon size={15} aria-hidden />
            <span className="sidebar-primary-label">{tx[label]}</span>
          </button>
        );
      })}
    </div>
  );
}

export function AutoeditNav({ page, onNavigate }: { page: string; onNavigate: (page: NavPage) => void }) {
  const tx = useAutoeditText();
  return (
    <div className="autoedit-nav" role="group" aria-label={tx.navLabel}>
      {GROUPS.map((group) => (
        <NavGroup key={group.label} title={tx[group.label]} items={group.items} page={page} onNavigate={onNavigate} tx={tx} />
      ))}
      <PluginPanelLinks />
    </div>
  );
}
