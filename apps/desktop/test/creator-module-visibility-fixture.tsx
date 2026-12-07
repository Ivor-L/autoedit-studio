import React from "react";
import { createRoot } from "react-dom/client";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { catalogs } from "@pi-desktop/i18n";
import { AutoeditNav } from "../src/features/autoedit/AutoeditNav";
import { WorkArtifactCard } from "../src/features/creator/WorkArtifactCards";
import { openCreatorNoticeTarget } from "../src/features/creator/jobRoutes";
import { useAppStore } from "../src/stores/app-store";
import { api } from "../src/lib/api";
import { ensureFactoryLoaded, currentFactory } from "../src/features/content-factory/store";
import "../src/styles/tokens.css";
import "../src/styles/base.css";
import "../src/styles/ui-kit.css";
import "../src/styles/settings.css";
import "../src/styles/chrome.css";
import "../src/features/creator/creator.css";

const errors: string[] = [], calls: string[] = [];
window.addEventListener("error", event => errors.push(event.message));
window.addEventListener("unhandledrejection", event => errors.push(String(event.reason)));
Object.assign(api, { loadNexcutFactory: async () => ({ version: 1, projects: [{ id: "kept", title: "Existing work", createdAt: "2026-12-02" }], scripts: [] }), saveNexcutFactory: async () => { calls.push("save"); } });
window.fetch = async () => { calls.push("fetch"); throw Error("Unexpected real request"); };
await ensureFactoryLoaded();
const i18n = createInstance();
await i18n.init({ lng: "zh-CN", resources: { "zh-CN": { translation: catalogs["zh-CN"] }, en: { translation: catalogs.en } } });
useAppStore.setState({ page: "edit", navStack: [{ page: "edit" }], navIndex: 0 });
function App() {
  const page = useAppStore(state => state.page);
  return <I18nextProvider i18n={i18n}><div style={{ display: "flex", minHeight: "100vh" }}>
    <aside style={{ width: 160, flexShrink: 0, padding: 12 }}><h1>NexCut</h1><AutoeditNav page={page} onNavigate={target => useAppStore.getState().setPage(target)} /></aside>
    <main style={{ minWidth: 0, padding: 12 }}><h2 data-current-page>{page}</h2>
      <WorkArtifactCard artifact={{ kind: "script", title: "Script", body: "Saved original text", sourceMessageId: "message", index: 0 }} scope={{ accountId: "owner", sessionId: "chat" }} />
    </main></div></I18nextProvider>;
}
createRoot(document.getElementById("root")!).render(<App />);
Object.assign(window, { creatorVisibilityFixture: {
  language: (language: string) => i18n.changeLanguage(language),
  request: (page: "profiles" | "projects" | "inspiration") => useAppStore.getState().setPage(page),
  history: () => { useAppStore.setState({ navStack: [{ page: "edit" }, { page: "profiles" }, { page: "materials" }], navIndex: 2 }); useAppStore.getState().navBack(); },
  notification: () => openCreatorNoticeTarget("owner", "old", { kind: "work", projectId: "kept" }),
  state: () => ({ errors, calls, page: useAppStore.getState().page, projects: currentFactory().projects.length }),
} });
