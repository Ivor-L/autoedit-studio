// Capsule tabs at the top of a hub (content factory, my assets); the active tab names the page.
import { SegmentedControl } from "../../components/ui";
import { useAppStore } from "../../stores/app-store";
import { HUB_PAGES, rememberHubPage, type HubId, type HubPage } from "../autoedit/hubs";
import { useAutoeditText } from "../autoedit/text";

const LABELS: Record<HubPage, "navInspiration" | "navAvatars" | "navStyles" | "navPresets" | "navMaterials" | "navProfiles"> = {
  inspiration: "navInspiration",
  avatars: "navAvatars",
  styles: "navStyles",
  presets: "navPresets",
  materials: "navMaterials",
  profiles: "navProfiles",
};

export function HubTabs({ hub, page }: { hub: HubId; page: HubPage }) {
  const tx = useAutoeditText();
  const setPage = useAppStore((s) => s.setPage);
  const title = hub === "factory" ? tx.navGroupFactory : hub === "profiles" ? tx.navProfiles : tx.navGroupAssets;
  return (
    <SegmentedControl<HubPage>
      className="nexcut-hub-tabs settings-segment-contrast"
      role="tablist" label={title} value={page}
      options={HUB_PAGES[hub].map((tab) => ({ value: tab, label: tx[LABELS[tab]], id: `nexcut-hub-tab-${tab}` }))}
      onChange={(tab) => {
        if (tab === page) return;
        rememberHubPage(tab);
        setPage(tab);
      }}
    />
  );
}
