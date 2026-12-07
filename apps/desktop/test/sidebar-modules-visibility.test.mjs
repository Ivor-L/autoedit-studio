import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import i18n from "i18next";
import { I18nextProvider } from "react-i18next";
import { catalogs } from "@pi-desktop/i18n";
import { createServer } from "vite";
import { readFile } from "node:fs/promises";

const session = (id, projectPath) => ({
  id,
  title: id,
  projectPath,
  createdAt: "2020-01-01T00:00:00Z",
  updatedAt: "2020-01-01T00:00:00Z",
});

test("settings sidebar modules hide and restore each sidebar module", async () => {
  const previousDocument = globalThis.document;
  const server = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    configFile: false,
    server: { middlewareMode: true, hmr: false, ws: false },
    esbuild: { jsx: "automatic" },
    appType: "custom",
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  try {
    const { Sidebar } = await server.ssrLoadModule("/src/components/Sidebar.tsx");
    const { SidebarModulesSettings } = await server.ssrLoadModule(
      "/src/components/settings/SidebarModulesSettings.tsx",
    );
    const { useAppStore } = await server.ssrLoadModule("/src/stores/app-store.ts");
    const { SettingsPluginsSection } = await server.ssrLoadModule(
      "/src/features/autoedit/SettingsPluginsSection.tsx",
    );
    const { visibleSettingsNav } = await server.ssrLoadModule("/src/lib/settings-search.ts");
    await i18n.init({ lng: "en", resources: { en: { translation: catalogs.en } } });

    const seed = {
      plugins: [
        { id: "fixture.panel", name: "Fixture panel", enabled: true, status: "ready", ui: { panel: "index.html" } },
        { id: "disabled.panel", name: "Disabled panel", enabled: false, status: "ready", ui: { panel: "index.html" } },
      ],
      sessions: [
        session("pinned-in-project", "/open"),
        session("project-row", "/open"),
        session("loose-row", null),
      ],
      sessionMeta: { "pinned-in-project": { pinned: true } },
      projectMeta: {},
      openProjectPaths: ["/open"],
      openProjects: [],
      workspace: null,
      activeProjectPath: null,
      activeSessionId: null,
      selectingSessionId: null,
      page: "chat",
      projectCollapsed: {},
      sessionView: { sort: "recent", archived: false },
    };
    const renderSidebar = (settings) => {
      Object.assign(useAppStore.getInitialState(), seed, { settings });
      globalThis.document = { documentElement: { dataset: { theme: "light" } } };
      return renderToStaticMarkup(
        createElement(
          I18nextProvider,
          { i18n },
          createElement(Sidebar, {
            creatorShell: false,
            onToggleSidebar() {},
            onNewTask() {},
            sidebarToggleShortcut: "",
            sidebarWidth: 275,
            onWidthChange() {},
            onWidthCommit() {},
            onResizeCollapse() {},
          }),
        ),
      );
    };
    const renderSettings = (settings) =>
      renderToStaticMarkup(
        createElement(
          I18nextProvider,
          { i18n },
          createElement(SidebarModulesSettings, {
            settings,
            saveSettings: async () => {},
          }),
        ),
      );
    const markers = {
      newTask: 'data-nav="new-task"',
      scheduled: 'data-nav="scheduled"',
      pinnedSessions: 'data-sidebar-session-section="pinned"',
      sessions: 'data-sidebar-session-section="temporary"',
      sessionSort: 'data-action="session-sort"',
      newSession: 'data-action="new-standalone-session"',
      projects: 'data-sidebar-section="projects"',
      newProject: 'data-action="new-project"',
      projectNewTask: 'class="sidebar-session-group-add"',
    };
    const children = {
      sessions: ["sessionSort", "newSession"],
      projects: ["newProject", "projectNewTask"],
    };
    const rows = (html) =>
      [...html.matchAll(/data-sidebar-session-row="([^"]+)"/g)].map((match) => match[1]);
    const toggle = (html, label) =>
      html.match(new RegExp(`<button[^>]*role="switch"[^>]*aria-label="${label}"[^>]*>`))?.[0] ?? "";
    const label = (id) => catalogs.en.settings.sidebarModule[id];

    // Default: active sidebar modules render and all stored switches remain on.
    // NexCut moved plugins into Settings; a version appears only for actionable updates.
    const storedModuleIds = [...Object.keys(markers), "pluginMarket", "buildVersion"];
    const defaults = renderSidebar({});
    for (const [id, marker] of Object.entries(markers)) {
      assert.ok(defaults.includes(marker), `${id} visible by default`);
    }
    assert.ok(defaults.includes('data-nav="settings"'));
    assert.doesNotMatch(defaults, /data-nav="plugins"|data-nav="build"/);
    const defaultCard = renderSettings({});
    assert.ok(defaultCard.includes(catalogs.en.settings.sidebarModules));
    for (const id of storedModuleIds) {
      assert.match(toggle(defaultCard, label(id)), /aria-checked="true"/, `${id} switch on`);
    }

    // Each module can be switched off on its own; Settings always stays.
    for (const [id, marker] of Object.entries(markers)) {
      const html = renderSidebar({ sidebarModules: { [id]: false } });
      assert.ok(!html.includes(marker), `${id} hidden`);
      assert.ok(html.includes('data-nav="settings"'), `settings kept with ${id} hidden`);
      for (const [other, otherMarker] of Object.entries(markers)) {
        if (other === id || children[id]?.includes(other)) continue;
        assert.ok(html.includes(otherMarker), `${other} unaffected by ${id}`);
      }
    }

    // Legacy sidebar preferences remain stored without restoring removed surfaces.
    assert.ok(visibleSettingsNav(false, false).some((item) => item.id === "plugins"));
    for (const enabled of [false, true]) {
      const settings = { sidebarModules: { pluginMarket: enabled, buildVersion: enabled } };
      const html = renderSidebar(settings);
      assert.doesNotMatch(html, /data-nav="plugins"|data-nav="build"/);
      assert.ok(html.includes('data-nav="settings"'));
      for (const id of ["pluginMarket", "buildVersion"]) {
        assert.ok(toggle(renderSettings(settings), label(id)).includes(`aria-checked="${enabled}"`));
      }
      const plugins = renderToStaticMarkup(createElement(I18nextProvider, { i18n }, createElement(SettingsPluginsSection)));
      assert.match(plugins, /data-action="open-plugin-market"/);
      assert.match(plugins, /data-plugin="fixture.panel"[\s\S]*data-action="open-plugin-panel"/);
      assert.doesNotMatch(plugins, /disabled.panel/);
    }
    const navigation = await readFile(new URL("../src/components/SidebarNavigation.tsx", import.meta.url), "utf8");
    assert.match(navigation, /showBuildVersion && updateReady && \(/);
    assert.match(navigation, /update\?\.status === "available" \|\| update\?\.status === "downloaded"/);

    // A hidden pinned section returns pins to their own list instead of losing them.
    const unpinnedView = renderSidebar({ sidebarModules: { pinnedSessions: false } });
    const projectGroup =
      unpinnedView.match(/data-sidebar-project-group="\/open"[\s\S]*?<\/section>/)?.[0] ?? "";
    assert.deepEqual(rows(projectGroup), ["pinned-in-project", "project-row"]);

    // A hidden section takes its buttons with it; the switches stay stored but disabled.
    const noSessions = { sidebarModules: { sessions: false, sessionSort: true } };
    const noSessionsHtml = renderSidebar(noSessions);
    assert.ok(!noSessionsHtml.includes(markers.sessionSort));
    assert.ok(!rows(noSessionsHtml).includes("loose-row"));
    const noSessionsCard = renderSettings(noSessions);
    assert.match(toggle(noSessionsCard, label("sessions")), /aria-checked="false"/);
    assert.match(toggle(noSessionsCard, label("sessionSort")), /aria-checked="true"[^>]*disabled=""/);
    assert.doesNotMatch(toggle(noSessionsCard, label("projects")), /disabled/);

    // Without projects the session list takes the freed height.
    const noProjects = renderSidebar({ sidebarModules: { projects: false } });
    assert.match(noProjects, /class="sidebar-standalone-sessions is-fill"/);
    assert.ok(!noProjects.includes('data-sidebar-project-group="/open"'));
    // Recent still lists project sessions, so they stay reachable.
    assert.deepEqual(rows(noProjects).filter((id) => id === "project-row"), ["project-row"]);

    // Scheduled stays off while scheduled tasks are disabled, and its switch says so.
    const scheduledOff = { scheduledTasksEnabled: false };
    assert.ok(!renderSidebar(scheduledOff).includes(markers.scheduled));
    assert.match(toggle(renderSettings(scheduledOff), label("scheduled")), /disabled=""/);
  } finally {
    await server.close();
    globalThis.document = previousDocument;
  }
});
