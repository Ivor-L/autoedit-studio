// Capsule tabs at the top of a hub (content factory, my assets); the active tab names the page.
import { useAppStore } from "../../stores/app-store";
import { HUB_PAGES, rememberHubPage, type HubId, type HubPage } from "../autoedit/hubs";
import { useAutoeditText } from "../autoedit/text";

const LABELS: Record<HubPage, "navInspiration" | "navScripts" | "navPresenter" | "navWorks" | "navAvatars" | "navStyles" | "navPresets" | "navMaterials"> = {
  inspiration: "navInspiration",
  scripts: "navScripts",
  presenter: "navPresenter",
  works: "navWorks",
  avatars: "navAvatars",
  styles: "navStyles",
  presets: "navPresets",
  materials: "navMaterials",
};

export function HubTabs({ hub, page }: { hub: HubId; page: HubPage }) {
  const tx = useAutoeditText();
  const setPage = useAppStore((s) => s.setPage);
  const title = hub === "factory" ? tx.navGroupFactory : tx.navGroupAssets;
  return (
    <div className="nexcut-hub-tabs" role="tablist" aria-label={title}>
      {HUB_PAGES[hub].map((tab) => (
        <button
          key={tab}
          type="button"
          role="tab"
          aria-selected={tab === page}
          className={`nexcut-hub-tab ${tab === page ? "active" : ""}`}
          data-hub-tab={tab}
          onClick={() => {
            if (tab === page) return;
            rememberHubPage(tab);
            setPage(tab);
          }}
        >
          {tx[LABELS[tab]]}
        </button>
      ))}
    </div>
  );
}
