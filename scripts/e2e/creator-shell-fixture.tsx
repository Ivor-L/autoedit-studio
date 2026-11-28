import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { catalogs } from "@pi-desktop/i18n";
import { Sidebar } from "../../apps/desktop/src/components/Sidebar";
import { Composer } from "../../apps/desktop/src/components/Composer";
import { ConversationTopbar } from "../../apps/desktop/src/components/ConversationTopbar";
import { ProjectsSection } from "../../apps/desktop/src/features/content-factory/ProjectsPage";
import { CreatorError } from "../../apps/desktop/src/features/creator/CreatorError";
import { factoryText } from "../../apps/desktop/src/features/content-factory/text";
import { ensureFactoryLoaded, upsertProject, upsertScript } from "../../apps/desktop/src/features/content-factory/store";
import { api } from "../../apps/desktop/src/lib/api";
import { useAppStore } from "../../apps/desktop/src/stores/app-store";
import type { AppSettings, ProviderPublic, SessionSummary } from "@pi-desktop/shared";
import "../../apps/desktop/src/features/autoedit/autoedit.css";
import "../../apps/desktop/src/features/content-factory/content-factory.css";

const failures: string[] = [];
window.addEventListener("error", event => failures.push(event.message));
window.addEventListener("unhandledrejection", event => failures.push(String(event.reason)));
Object.assign(api, {
  loadNexcutFactory: async () => null, saveNexcutFactory: async () => {},
  nexcutAccountStatus: async () => ({ loggedIn: true, user: { id: "fixture", name: "Creator" }, credits: 100 }),
  onHostStatus: () => () => {}, backgroundTasksList: async () => ({ tasks: [] }), onBackgroundTasksChanged: () => () => {},
  getSessionCollaboration: async () => ({ status: "idle" }),
  getTodos: async (sessionId: string) => ({ sessionId, todos: [], revision: 0 }),
});
const provider = { id: "fixture", name: "Fixture", enabled: true, authKind: "none", supportedThinkingLevels: ["off"],
  defaultModelId: "model-a", models: [{ id: "model-a", alias: "Model A", thinkingLevels: ["off"] }, { id: "model-b", alias: "Model B", thinkingLevels: ["off"] }] } as ProviderPublic;
const session = { id: "chat", title: "@/Users/fixture/scratch/source.md Create a travel script", mode: "agent", permissionMode: "ask", projectPath: "/work/apps", providerId: "fixture", modelId: "model-a", thinkingLevel: "off", createdAt: "2026-11-27T00:00:00Z", updatedAt: "2026-11-27T00:00:00Z" } as SessionSummary;
Object.assign(api, { configureSession: async (_id: string, config: Partial<SessionSummary>) => { Object.assign(session, config); return { session: { ...session } }; } });
useAppStore.setState({ page: "chat", activeSessionId: "chat", sessions: [session], providers: [provider], providerModels: {}, recentModels: [],
  workspace: { path: "/work/apps", name: "apps" }, activeProjectPath: "/work/apps", openProjectPaths: ["/work/apps"], messages: [],
  settings: { defaultProviderId: "fixture", defaultModelId: "model-a", enterToSend: true } as AppSettings,
});
await ensureFactoryLoaded();
upsertScript({ id: "draft", title: "Draft work", body: "", updatedAt: "now" });
upsertProject({ id: "work", title: "A new travel story", topic: "Travel", scriptId: "draft", createdAt: "now" });
const renderer = createRoot(document.getElementById("root")!);
let sent = 0;
function Surface() {
  return <div className="creator-fixture">
    <Sidebar onToggleSidebar={() => {}} onNewTask={() => {}} sidebarToggleShortcut="" sidebarWidth={260} onWidthChange={() => {}} onWidthCommit={() => {}} onResizeCollapse={() => {}} />
    <main><ConversationTopbar sidebarCollapsed={false} workPanelOpen={false} onToggleSidebar={() => {}} onNewTask={() => {}} onOpenSearch={() => {}} />
      <div className="creator-fixture-content"><ProjectsSection tx={factoryText(i18n.language)} onOpenSource={() => {}} onDelete={async () => {}} />
        <CreatorError error="FileNotFoundError: /private/fixture/plan.json" /></div>
      <Composer onSendPrompt={async () => { sent++; return true; }} />
    </main>
  </div>;
}
await i18n.use(initReactI18next).init({ lng: "en", resources: { en: { translation: catalogs.en }, "zh-CN": { translation: catalogs["zh-CN"] } }, interpolation: { escapeValue: false } });
const show = async (language: string) => { await i18n.changeLanguage(language); flushSync(() => renderer.render(<Surface />)); };
await show("en");
Object.assign(window, { creatorFixture: { show, state: () => ({ failures, sent, model: useAppStore.getState().sessions[0].modelId,
  permission: useAppStore.getState().sessions[0].permissionMode }) } });
