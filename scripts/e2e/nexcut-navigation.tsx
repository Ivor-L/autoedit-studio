import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { catalogs, flattenCatalog } from "@pi-desktop/i18n";
import { Sidebar } from "../../apps/desktop/src/components/Sidebar";
import { SettingsDialog } from "../../apps/desktop/src/features/settings/SettingsDialog";
import { AutoeditHomeTitle, AutoeditQuickActions } from "../../apps/desktop/src/features/autoedit/AutoeditQuickActions";
import { openDraftHome } from "../../apps/desktop/src/features/autoedit/draftHome";
import { useAppStore } from "../../apps/desktop/src/stores/app-store";
import { ensureFactoryLoaded, resetFactoryForTests, normalizeFactory, currentFactory } from "../../apps/desktop/src/features/content-factory/store";
import { scopeCreatorJobs } from "../../apps/desktop/src/features/creator/jobStatus";

window.piDesktop = {
  platform: "darwin", on() { return () => {}; },
  async invoke(channel) {
    if (channel.endsWith("/factory/load")) return { ok: true, data: null };
    if (channel.endsWith("/factory/save")) return { ok: true, data: undefined };
    if (channel.includes("updates")) return { ok: true, data: { mode: "disabled", status: "idle", currentVersion: "0.23.0", preference: "off" } };
    if (channel.includes("scenic") || channel.includes("Destinations")) return { ok: true, data: [] };
    throw new Error("Unexpected fixture IPC: " + channel);
  },
};
await i18n.use(initReactI18next).init({
  lng: "en", fallbackLng: "en", keySeparator: false,
  resources: { en: { translation: flattenCatalog(catalogs.en) } },
  interpolation: { escapeValue: false },
});
useAppStore.setState({
  page: "edit", settings: { theme: "dark", language: "en", defaultMode: "agent", developerMode: false, enterToSend: true },
  settingsTab: "chat", settingsOpen: false, sessions: [],
  plugins: [{ id: "fixture.panel", name: "Fixture panel", enabled: true, status: "ready", ui: { panel: "index.html" } }],
  version: { version: "0.23.0" },
});
await ensureFactoryLoaded();
resetFactoryForTests(normalizeFactory({ ...currentFactory(), creatorNotices: [
  { id: "historical-edit-done", accountId: "navigation-account", kind: "edit", status: "done", title: "Old generated result", target: { kind: "edit", jobId: "old-edit" }, createdAt: "2026-11-28T12:00:00Z" },
  { id: "historical-work-edit", accountId: "navigation-account", kind: "edit", status: "failed", title: "Linked old edit", target: { kind: "work", projectId: "old-work" }, createdAt: "2026-11-28T12:00:00Z" },
] }));
scopeCreatorJobs("navigation-account");
function Fixture() {
  const page = useAppStore((s) => s.page);
  const settingsOpen = useAppStore((s) => s.settingsOpen);
  return <div className="app-shell" style={{ width: "100vw", height: "100vh" }}>
    <Sidebar onToggleSidebar={() => {}} onNewTask={openDraftHome} sidebarToggleShortcut="" sidebarWidth={275} onWidthChange={() => {}} onWidthCommit={() => {}} onResizeCollapse={() => {}} />
    <section className="main-pane" data-page={page}>
      <div className="main-titlebar" />
      <div className="page-frame">
        {page === "chat" ? <><h1><AutoeditHomeTitle /></h1><AutoeditQuickActions /><textarea className="composer-input" aria-label="Fixture composer" /></> : <h1>{page}</h1>}
      </div>
    </section>
    {settingsOpen && <SettingsDialog onClose={() => useAppStore.getState().closeSettings()} />}
  </div>;
}
flushSync(() => createRoot(document.getElementById("root")).render(<Fixture />));
const frame = () => new Promise(requestAnimationFrame);
async function until(predicate, message) {
  for (let i = 0; i < 120; i += 1) { if (predicate()) return; await frame(); }
  throw new Error(message);
}
function assert(value, message) { if (!value) throw new Error(message); }
function click(selector) {
  const node = document.querySelector(selector); assert(node, "Missing " + selector);
  node.focus(); flushSync(() => node.click());
}
window.uiProbe = async () => {
  const alignedNav = ["new-task", "autoedit-factory", "autoedit-edit", "autoedit-assets"];
  assert(!document.querySelector('[data-nav="scheduled"]'), "creator schedules are managed in Settings");
  assert(!document.querySelector('[data-nav="plugins"]') && !document.querySelector('[data-nav="plugin-fixture.panel"]'), "plugins live in Settings");
  // Settings is an icon-only button on the right of the one-row footer, so it is not in the label column.
  assert(document.querySelector('[data-nav="settings"] svg'), "settings icon present");
  const baseline = document.querySelector('[data-nav="new-task"]');
  const iconX = baseline.querySelector("svg").getBoundingClientRect().x;
  const labelX = baseline.querySelector("span").getBoundingClientRect().x;
  for (const nav of alignedNav) {
    const row = document.querySelector(`[data-nav="${nav}"]`);
    assert(row, `Missing navigation row ${nav}`);
    const icon = row.querySelector("svg").getBoundingClientRect();
    const label = row.querySelector("span").getBoundingClientRect();
    assert(Math.abs(icon.x - iconX) < 0.5, `${nav} icon is off the navigation column`);
    assert(Math.abs(label.x - labelX) < 0.5, `${nav} label is off the navigation column`);
    assert(Math.abs(row.getBoundingClientRect().height - 32) < 0.5, `${nav} row height differs`);
  }
  // Hub entries open their first tab (or the last one used); smart edit opens directly.
  const entries: Array<[string, string]> = [["factory", "inspiration"], ["edit", "edit"], ["assets", "avatars"]];
  const routes = entries.map(([, page]) => page);
  for (const [entry, page] of entries) {
    click(`[data-nav="autoedit-${entry}"]`);
    assert(useAppStore.getState().page === page, "Route " + page);
    if (page === "edit") {
      assert(!document.querySelector('[data-nav="autoedit-edit"] .creator-nav-unread'), "old edit notices never light the smart-edit dot");
      assert(!document.querySelector('[role="dialog"],.creator-notice-list'), "smart edit navigates without a result popup");
      assert(currentFactory().creatorNotices?.length === 2, "old records are retained, not marked read/deleted");
    }
    click('[data-nav="settings"]');
    await until(() => document.querySelector('[role="dialog"] input') === document.activeElement, "Dialog focus");
    assert(useAppStore.getState().page === page, "Settings preserved page");
    assert(document.querySelector('[role="dialog"]').contains(document.activeElement), "Focus inside dialog");
    document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    await until(() => !document.querySelector('[role="dialog"]'), "Escape closed settings");
    assert(document.activeElement?.getAttribute("data-nav") === "settings", "Focus restored to settings");
  }
  click('[data-nav="settings"]');
  await until(() => document.querySelector('[role="dialog"] input') === document.activeElement, "Second dialog focus");
  const dialog = document.querySelector('[role="dialog"]');
  const first = dialog.querySelector('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])');
  first.focus(); first.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true, cancelable: true }));
  assert(document.activeElement?.getAttribute("data-nav") === "close-settings", "Shift+Tab wrapped");
  click('[data-nav="close-settings"]');
  click('[data-nav="new-task"]');
  await until(() => document.activeElement?.classList.contains("composer-input"), "Draft focused composer");
  assert(useAppStore.getState().sessions.length === 0, "No empty session persisted");
  assert(document.querySelectorAll('.sidebar [data-nav="new-task"]').length === 1, "Single New task");
  click('[data-nav="autoedit-edit"]');
  click('[data-nav="autoedit-brand"]');
  assert(useAppStore.getState().page === "chat", "Brand opens draft");
  flushSync(() => useAppStore.setState({ settings: { ...useAppStore.getState().settings, sidebarModules: { newTask: false } } }));
  assert(!document.querySelector('.sidebar [data-nav="new-task"]'), "New task visibility honored");
  assert(document.querySelector('[data-nav="autoedit-edit"]'), "Editing entry retained");
  flushSync(() => useAppStore.setState({ settings: { ...useAppStore.getState().settings, sidebarModules: {} } }));
  return { editingRoutes: routes, settingsPreservedRoutes: true, escape: true, focusRestore: true, focusTrap: true, draftWithoutSession: true, singleNewTask: true, sidebarVisibility: true };
};
