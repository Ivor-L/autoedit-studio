import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { catalogs } from "@pi-desktop/i18n";
import { createServer } from "vite";

/**
 * The content-factory renderer modules loaded through Vite SSR with the production wiring
 * (store, app store, cloud client). Only the real edges are replaced: the IPC bridge (`api`
 * methods) and the network (`fetch`). Server rendering runs no effects, so a page renders
 * its first frame; effect-driven behavior is covered by the services and the Electron path.
 */
export async function contentFactorySsr(t) {
  const server = await createServer({
    root: fileURLToPath(new URL("../..", import.meta.url)),
    configFile: false,
    logLevel: "silent",
    server: { middlewareMode: true, hmr: false, ws: false },
    esbuild: { jsx: "automatic" },
    appType: "custom",
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  t.after(() => server.close());
  const load = (path) => server.ssrLoadModule(path);
  const { api } = await load("/src/lib/api.ts");
  const originalApi = { ...api };
  t.after(() => Object.assign(api, originalApi));
  Object.assign(api, {
    listNexcutStyles: async () => [],
    readNexcutStyle: async (name) => ({ name, profile: {}, summary: "", sampleCount: 0 }),
    loadNexcutFactory: async () => null,
    saveNexcutFactory: async () => undefined,
  });
  const store = await load("/src/features/content-factory/store.ts");
  const { useAppStore } = await load("/src/stores/app-store.ts");
  const i18n = {};
  for (const lng of ["zh-CN", "en"]) {
    const instance = createInstance();
    await instance.init({ lng, resources: { [lng]: { translation: catalogs[lng] } } });
    i18n[lng] = instance;
  }
  const render = (element, lng = "zh-CN") => renderToStaticMarkup(createElement(I18nextProvider, { i18n: i18n[lng] }, element));
  /** The factory snapshot pages read through useFactory(). */
  const snapshot = () => {
    let value;
    function Probe() { value = store.useFactory(); return null; }
    renderToStaticMarkup(createElement(Probe));
    return value;
  };
  return { load, api, store, useAppStore, render, snapshot };
}
