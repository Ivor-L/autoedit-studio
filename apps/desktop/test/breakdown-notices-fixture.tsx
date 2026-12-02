import React from "react";
import { createRoot } from "react-dom/client";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { catalogs } from "@pi-desktop/i18n";
import { AutoeditNav } from "../src/features/autoedit/AutoeditNav";
import { api } from "../src/lib/api";
import { useAppStore } from "../src/stores/app-store";
import { currentFactory, ensureFactoryLoaded, normalizeFactory, resetFactoryForTests } from "../src/features/content-factory/store";
import { baselineProfile } from "../src/features/content-factory/profiles";
import { loadProfiles } from "../src/features/content-factory/profileStore";
import { scopeCreatorJobs } from "../src/features/creator/jobStatus";
import { persistCreatorNotice } from "../src/features/creator/jobNotices";
import { pollIterationNotices } from "../src/features/content-factory/iterationNotices";
import type { CreatorNotice } from "../src/features/creator/jobNoticeModel";
import "../src/styles/globals.css";

const errors: string[] = [], notifications: CreatorNotice[] = [];
window.addEventListener("error", event => errors.push(event.message));
window.addEventListener("unhandledrejection", event => errors.push(String(event.reason)));
const failed: CreatorNotice = { id: "old-failed", accountId: "owner", profileId: "default", kind: "breakdown", status: "failed", title: "Failed source", target: { kind: "inspiration", inspirationId: "source" }, createdAt: "2026-12-01T00:00:00Z" };
Object.assign(api, {
  loadNexcutFactory: async () => ({ version: 1, scripts: [], projects: [], creatorNotices: [failed] }),
  saveNexcutFactory: async () => {},
  nexcutAccountStatus: async () => ({ loggedIn: true, user: { id: "owner" } }),
});
window.fetch = async input => {
  const path = new URL(String(input)).pathname;
  if (path !== "/api/cloud/content/profiles") throw Error("Unexpected fixture HTTP: " + path);
  return Response.json({ ok: true, data: { profiles: [{ ...baselineProfile("Offline creator", "Useful lessons"), id: "default", revision: 1, createdAt: "2026-12-01", updatedAt: "2026-12-01" }], defaultProfileId: "default", activeProfileId: "default", maxProfiles: 5 } });
};
await ensureFactoryLoaded(); await loadProfiles(true); scopeCreatorJobs("owner");
const i18n = createInstance();
await i18n.init({ lng: "zh-CN", resources: { "zh-CN": { translation: catalogs["zh-CN"] } } });
useAppStore.setState({ page: "chat" });
function App() {
  const page = useAppStore(state => state.page);
  return <I18nextProvider i18n={i18n}><div style={{ display: "flex", minHeight: "100vh" }}>
    <aside style={{ width: 240, flexShrink: 0, padding: 16 }}><h1>NexCut</h1><AutoeditNav page={page} onNavigate={next => useAppStore.setState({ page: next })} /></aside>
    <main style={{ padding: 24, minWidth: 0 }}><h2>{page === "chat" ? "新建" : "内容工厂"}</h2><p>离线通知回归验证</p></main>
  </div></I18nextProvider>;
}
createRoot(document.getElementById("root")!).render(<App />);
Object.assign(window, { breakdownNoticeFixture: {
  state: () => ({ page: useAppStore.getState().page, notices: currentFactory().creatorNotices, errors, notifications }),
  restore: () => resetFactoryForTests(normalizeFactory(structuredClone(currentFactory()))),
  addSuccess: () => persistCreatorNotice({ ...failed, id: "success", status: "done", title: "Useful result" }, () => true),
  poll: () => pollIterationNotices("owner", {
    now: () => new Date("2026-12-01"), save: persistCreatorNotice,
    read: async path => ({ items: path.startsWith("/notices") ? [{ id: "failure", sourceId: "source", profileId: "default", title: "Failed source", status: "failed" }] : [] }),
    notify: async notice => { notifications.push(notice); },
  }, new AbortController().signal),
} });
