import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { catalogs } from "@pi-desktop/i18n";
import { createServer } from "vite";

/**
 * NexCut's empty home keeps a fixed creator title rather than a project-title
 * switcher. Project and temporary identity still belong to the active session:
 * an opened workspace must not turn a temporary session into a project session.
 *
 * ChatSurface renders the real composer, which reads browser globals at render
 * time, so this process provides the few it needs. Server rendering runs no
 * effects: the assertion reads the first frame of the mount.
 */
globalThis.window ??= {
  piDesktop: undefined,
  addEventListener() {},
  removeEventListener() {},
  matchMedia: () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  }),
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
};
globalThis.localStorage ??= globalThis.window.localStorage;
globalThis.requestAnimationFrame ??= (callback) => setTimeout(callback, 0);
globalThis.cancelAnimationFrame ??= (handle) => clearTimeout(handle);

const emptyStateOf = (html) => ({
  html,
  kind: html.match(/data-home-session-kind="([^"]*)"/)?.[1],
  title: html.match(/<h1>([\s\S]*?)<\/h1>/)?.[1] ?? "",
});

test("NexCut creator home preserves project and temporary identity without a project-title switcher", async (t) => {
  const server = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    configFile: false,
    logLevel: "silent",
    server: { middlewareMode: true, hmr: false, ws: false },
    esbuild: { jsx: "automatic" },
    appType: "custom",
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  t.after(() => server.close());

  const { ChatSurface } = await server.ssrLoadModule(
    "/src/components/ChatSurface.tsx",
  );
  const { useAppStore } = await server.ssrLoadModule("/src/stores/app-store.ts");
  const i18n = createInstance();
  await i18n.init({ lng: "en", resources: { en: { translation: catalogs.en } } });

  const render = (state) => {
    Object.assign(useAppStore.getInitialState(), {
      activeSessionId: undefined,
      selectingSessionId: undefined,
      retainedSessionIds: [],
      sessions: [],
      messages: [],
      workspace: null,
      activeProjectPath: undefined,
      error: null,
      ...state,
    });
    return emptyStateOf(
      renderToStaticMarkup(
        createElement(I18nextProvider, { i18n }, createElement(ChatSurface, {})),
      ),
    );
  };

  const assertCreatorHome = ({ html, title }) => {
    assert.equal(title, "What will you create today?");
    assert.match(html, /data-composer-dock="home"/);
    assert.match(html, /aria-label="Quick actions"/);
    assert.deepEqual([...html.matchAll(/data-quick="([^"]+)"/g)].map((match) => match[1]),
      ["video", "script", "presenter", "edit"]);
    assert.doesNotMatch(html, /home-project-switcher|switch project:|Demo App|demo-app|work\/demo-app/i);
  };

  // Opening a project keeps its classification but not a project-specific title.
  const opened = render({
    workspace: { path: "/work/demo-app", name: "Demo App" },
    activeProjectPath: "/work/demo-app",
  });
  assert.equal(opened.kind, "project");
  assertCreatorHome(opened);

  // An unnamed project does not expose its folder in the creator home either.
  const unnamed = render({ workspace: { path: "/work/demo-app" } });
  assert.equal(unnamed.kind, "project");
  assertCreatorHome(unnamed);

  const projectSession = render({
    activeSessionId: "project-session",
    sessions: [{ id: "project-session", title: "New task", projectPath: "/work/demo-app" }],
    workspace: { path: "/work/demo-app", name: "Demo App" },
  });
  assert.equal(projectSession.kind, "project");
  assertCreatorHome(projectSession);

  // A session on screen decides: a temporary session stays temporary even when
  // a workspace is still open.
  const temporary = render({
    activeSessionId: "s1",
    sessions: [{ id: "s1", title: "New task", projectPath: null }],
    workspace: { path: "/work/demo-app", name: "Demo App" },
    activeProjectPath: "/work/demo-app",
  });
  assert.equal(temporary.kind, "temporary");
  assertCreatorHome(temporary);

  // A bare home uses the same creator entry points without inventing a session.
  const bare = render({});
  assert.equal(bare.kind, "empty");
  assertCreatorHome(bare);
});
