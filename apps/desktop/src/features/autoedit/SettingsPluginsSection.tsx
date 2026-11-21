// Settings → Plugins (NexCut): plugin panels such as the WeChat BOT, and the way into the plugin
// marketplace. Kept light on purpose: the full marketplace page loads only when opened.
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { PluginSummary } from "@pi-desktop/shared";
import { IconExternal, IconPlug } from "../../components/icons";
import { api } from "../../lib/api";
import { useAppStore } from "../../stores/app-store";
import { usePluginBrowseState } from "../plugins/browse-state";
import { useAutoeditText } from "./text";

/** Localized panel title, falling back to the plugin name. */
export function panelTitle(p: PluginSummary, lang: string): string {
  const title = p.ui?.title;
  if (typeof title === "string" && title) return title;
  if (title && typeof title === "object") {
    const map = title as Record<string, string>;
    const key = Object.keys(map).find((k) => k === lang) ?? Object.keys(map).find((k) => lang.startsWith(k.split("-")[0]));
    if (key && map[key]) return map[key];
  }
  return p.name;
}

export function SettingsPluginsSection() {
  const tx = useAutoeditText();
  const { i18n } = useTranslation();
  const plugins = useAppStore((s) => s.plugins);
  const lang = i18n.resolvedLanguage ?? i18n.language ?? "en";
  const panels = useMemo(
    () => (plugins ?? []).filter((p) => p.enabled && p.status === "ready" && p.ui?.panel),
    [plugins],
  );
  const openMarket = () => {
    usePluginBrowseState.getState().setTab("market");
    const state = useAppStore.getState();
    state.closeSettings();
    state.setPage("plugins");
  };
  return (
    <div className="nexcut-settings-plugins">
      <div className="nexcut-settings-plugins-head">
        <button type="button" className="autoedit-act primary" data-action="open-plugin-market" onClick={openMarket}>
          <IconExternal size={13} aria-hidden /> {tx.pluginsOpenMarket}
        </button>
      </div>
      {panels.length ? (
        <ul className="nexcut-settings-plugin-list">
          {panels.map((p) => (
            <li key={p.id} className="nexcut-settings-plugin-row" data-plugin={p.id}>
              <IconPlug size={15} aria-hidden />
              <span className="nexcut-settings-plugin-name">{panelTitle(p, lang)}</span>
              <button type="button" className="autoedit-act" data-action="open-plugin-panel" onClick={() => void api.openPluginPanel(p.id)}>
                {tx.pluginsOpenPanel}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="dest-row-meta">{tx.pluginsNoPanels}</p>
      )}
    </div>
  );
}
