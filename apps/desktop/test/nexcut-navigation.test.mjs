import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import i18n from "i18next";
import { I18nextProvider } from "react-i18next";
import { catalogs } from "@pi-desktop/i18n";
import { createServer } from "vite";

test("NexCut workspace navigation composes with the 0.23 sidebar and draft home", async () => {
  const server = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    configFile: false,
    server: { middlewareMode: true, hmr: false, ws: false },
    esbuild: { jsx: "automatic" },
    appType: "custom",
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  const previousDocument = globalThis.document;
  const previousFrame = globalThis.requestAnimationFrame;
  try {
    const { Sidebar } = await server.ssrLoadModule("/src/components/Sidebar.tsx");
    const { useAppStore } = await server.ssrLoadModule("/src/stores/app-store.ts");
    const { openDraftHome } = await server.ssrLoadModule("/src/features/autoedit/draftHome.ts");
    await i18n.init({ lng: "en", resources: { en: { translation: catalogs.en } } });
    globalThis.document = {
      documentElement: { dataset: { theme: "light" } },
      querySelector: () => null,
    };
    globalThis.requestAnimationFrame = (callback) => { callback(); return 1; };
    const seed = {
      page: "edit", settings: {}, settingsOpen: false,
      sessions: [], openProjectPaths: [], openProjects: [],
      sessionMeta: {}, projectMeta: {}, projectCollapsed: {},
      workspace: null, activeProjectPath: null,
      activeSessionId: undefined, selectingSessionId: undefined,
      sessionView: { sort: "recent", archived: false },
      navStack: [{ page: "edit" }], navIndex: 0,
      plugins: [
        { id: "fixture.ready", name: "Fixture panel", enabled: true, status: "ready", ui: { panel: "index.html" } },
        { id: "fixture.disabled", name: "Disabled panel", enabled: false, status: "ready", ui: { panel: "index.html" } },
      ],
    };
    const render = (settings = {}, overrides = {}) => {
      Object.assign(useAppStore.getInitialState(), seed, { settings }, overrides);
      return renderToStaticMarkup(createElement(I18nextProvider, { i18n }, createElement(Sidebar, {
        onToggleSidebar() {}, onNewTask() {}, sidebarToggleShortcut: "", sidebarWidth: 275,
        onWidthChange() {}, onWidthCommit() {}, onResizeCollapse() {},
      })));
    };
    const html = render();
    for (const nav of ["autoedit-brand", "new-task", "autoedit-factory", "autoedit-edit", "autoedit-assets", "settings"]) {
      assert.equal(html.split(`data-nav="${nav}"`).length - 1, 1, `${nav} occurs exactly once`);
    }
    assert.ok(!html.includes('data-nav="scheduled"'), "creator schedules are managed in Settings");
    assert.ok(!html.includes('data-nav="autoedit-chat"'));
    // The version button only appears when an update is ready; NexCut updates are disabled.
    assert.ok(!html.includes('data-nav="build"'));
    assert.ok(!html.includes('data-nav="plugin-fixture.disabled"'));
    // Plugins (marketplace and panels such as the WeChat BOT) live in Settings, not the sidebar.
    assert.ok(!html.includes('data-nav="plugins"'));
    assert.ok(!html.includes('data-nav="plugin-fixture.ready"'));
    assert.match(html, /aria-current="page" data-nav="autoedit-edit"/);
    assert.equal(html.split('aria-current="page"').length - 1, 1, "only the current page is marked");
    // Sidebar: the content factory hub, smart edit, and the asset hub; hubs switch pages with capsule tabs.
    const order = [...html.matchAll(/data-nav="autoedit-([a-z]+)"/g)].map((match) => match[1]);
    assert.deepEqual(order, ["brand", "factory", "edit", "assets"]);
    for (const [page, entry] of [["presets", "assets"], ["styles", "assets"], ["projects", "factory"], ["inspiration", "factory"]]) {
      assert.match(render({}, { page }), new RegExp(`aria-current="page" data-nav="autoedit-${entry}"`), `${page} highlights ${entry}`);
    }
    const hidden = render({ sidebarModules: { newTask: false, scheduled: false, pluginMarket: false } });
    assert.ok(!hidden.includes('data-nav="new-task"'));
    for (const nav of ["autoedit-factory", "autoedit-edit", "autoedit-assets", "settings"]) assert.ok(hidden.includes(`data-nav="${nav}"`));

    useAppStore.setState(seed);
    for (const page of ["inspiration", "projects", "edit", "avatars", "styles", "presets", "materials"]) {
      useAppStore.getState().setPage(page);
      const stack = useAppStore.getState().navStack;
      useAppStore.getState().openSettings();
      assert.equal(useAppStore.getState().settingsOpen, true);
      assert.equal(useAppStore.getState().page, page);
      assert.strictEqual(useAppStore.getState().navStack, stack);
      useAppStore.getState().closeSettings();
      assert.equal(useAppStore.getState().page, page);
    }
    let sessionCreates = 0;
    const pendingPlan = { id: "pending-plan", status: "pending" };
    useAppStore.setState({
      activeSessionId: "local", sessions: [{ id: "local", title: "Existing", createdAt: "2020-01-01", updatedAt: "2020-01-01" }],
      pendingPlans: { local: pendingPlan }, settingsOpen: true,
      newSession: async () => { sessionCreates += 1; },
    });
    const beforeSessions = useAppStore.getState().sessions;
    openDraftHome();
    assert.equal(useAppStore.getState().page, "chat");
    assert.equal(useAppStore.getState().settingsOpen, false);
    assert.equal(useAppStore.getState().activeSessionId, undefined);
    assert.strictEqual(useAppStore.getState().sessions, beforeSessions);
    assert.strictEqual(useAppStore.getState().pendingPlans.local, pendingPlan);
    assert.equal(sessionCreates, 0);
    useAppStore.setState({
      activeSessionId: "remote", settingsOpen: true,
      sessions: [{ id: "remote", source: "remote" }],
    });
    openDraftHome();
    assert.equal(sessionCreates, 1, "remote home retains the remote new-session path");
    assert.equal(useAppStore.getState().settingsOpen, false);
  } finally {
    globalThis.document = previousDocument;
    globalThis.requestAnimationFrame = previousFrame;
    await server.close();
  }
});
