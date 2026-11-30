import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { SegmentedControl } from "../../apps/desktop/src/components/ui";
import { HubTabs } from "../../apps/desktop/src/features/content-factory/HubTabs";
import { HUB_PAGES, lastHubPage, type HubPage } from "../../apps/desktop/src/features/autoedit/hubs";
import { useAutoeditText } from "../../apps/desktop/src/features/autoedit/text";
import { useAppStore } from "../../apps/desktop/src/stores/app-store";
import "../../apps/desktop/src/features/content-factory/content-factory.css";

window.piDesktop = { platform: "darwin", on() { return () => {}; }, async invoke() { throw Error("Asset tab styling must not invoke native operations"); } } as unknown as typeof window.piDesktop;
window.fetch = async () => { throw Error("Asset tab styling must not access network"); };
await i18n.use(initReactI18next).init({ lng: "zh-CN", fallbackLng: "en", resources: { "zh-CN": { translation: {} }, en: { translation: {} } } });
useAppStore.setState({ page: "presets", settings: {}, navStack: [{ page: "presets" }], navIndex: 0 });
const root = createRoot(document.getElementById("root")!);
function Fixture() {
  const page = useAppStore(state => state.page) as HubPage;
  const tx = useAutoeditText();
  const options = [{ value: "avatars", label: tx.navAvatars }, { value: "styles", label: tx.navStyles }, { value: "presets", label: tx.navPresets }, { value: "materials", label: tx.navMaterials }];
  return <main style={{ padding: "24px", maxWidth: "900px", minWidth: 0 }}>
    <section data-asset-tabs style={{ display: "grid", gap: "12px", marginBottom: "32px" }}><h1 className="page-title">{tx.navGroupAssets}</h1><HubTabs hub="assets" page={page} /><output data-active-page>{page}</output></section>
    <section data-reference-tabs style={{ display: "grid", justifyItems: "start", gap: "12px" }}><h2 className="page-title">Shared reference</h2><SegmentedControl className="cf-workspace-tabs settings-segment-contrast" role="tablist" label="Reference" value={page} onChange={() => {}} options={options} /></section>
  </main>;
}
const render = () => flushSync(() => root.render(<Fixture />)); render();
const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
const check = (value: unknown, message: string) => { if (!value) throw Error(message); };
const node = () => document.querySelector<HTMLElement>('[data-asset-tabs] [role="tablist"]')!;
const reference = () => document.querySelector<HTMLElement>('[data-reference-tabs] [role="tablist"]')!;
const properties = ["backgroundColor", "backgroundImage", "boxShadow", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "columnGap", "rowGap", "borderTopWidth", "borderRadius"] as const;
const itemProperties = ["borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "borderRadius", "backgroundColor", "color", "fontSize", "fontWeight", "lineHeight", "boxShadow"] as const;
function metrics() {
  const actual = node(), expected = reference();
  const a = getComputedStyle(actual), b = getComputedStyle(expected);
  for (const key of properties) check(a[key] === b[key], `Asset track ${key}: ${a[key]} != ${b[key]}`);
  const tabs = [...actual.querySelectorAll<HTMLButtonElement>('[role="tab"]')], refs = [...expected.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  check(tabs.length === 4 && tabs.filter(tab => tab.getAttribute("aria-selected") === "true").length === 1, "Four tabs and one selected");
  tabs.forEach((tab, index) => { const x = getComputedStyle(tab), y = getComputedStyle(refs[index]); for (const key of itemProperties) check(x[key] === y[key], `Asset button ${key}: ${x[key]} != ${y[key]}`); check(x.borderTopWidth === "0px" && x.fontWeight === "400", "No individual outlines or bold labels"); const r = tab.getBoundingClientRect(); check(r.left >= 0 && r.right <= innerWidth, "Tab stays inside viewport"); });
  check(document.documentElement.scrollWidth <= innerWidth, "No horizontal overflow");
  return { background: a.backgroundColor, gap: a.columnGap, tabs: tabs.length, selected: tabs.find(tab => tab.getAttribute("aria-selected") === "true")?.id };
}
Object.assign(window, {
  async assetTabsSetup(theme: string, language: string) { document.documentElement.dataset.theme = theme; await i18n.changeLanguage(language); flushSync(() => useAppStore.setState({ page: "presets" })); render(); await frame(); },
  async assetTabsProbe() {
    const before = useAppStore.getState().navStack;
    for (const page of HUB_PAGES.assets) {
      const tab = document.getElementById(`nexcut-hub-tab-${page}`)!;
      flushSync(() => tab.click()); await frame();
      check(useAppStore.getState().page === page && tab.getAttribute("aria-selected") === "true" && lastHubPage("assets") === page, "Click selects and remembers the asset page");
      const length = useAppStore.getState().navStack.length; flushSync(() => tab.click()); check(useAppStore.getState().navStack.length === length, "Clicking selected tab does not navigate twice");
      metrics();
    }
    check(useAppStore.getState().navStack !== before, "Real app navigation is exercised");
    flushSync(() => useAppStore.setState({ page: "presets" })); await frame(); return metrics();
  },
  assetTabsMetrics: metrics,
});
