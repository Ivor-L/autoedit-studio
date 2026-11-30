import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createElement } from "react";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

test("content-factory dialogs take clicks back from the pointer-transparent overlay root", async () => {
  const ui = await readFile(new URL("../src/styles/ui-kit.css", import.meta.url), "utf8");
  assert.match(ui, /#pi-desktop-overlays\s*{[^}]*pointer-events:\s*none/, "the shared overlay root ignores the pointer");
  const css = await readFile(new URL("../src/features/autoedit/autoedit.css", import.meta.url), "utf8");
  assert.match(css, /#pi-desktop-overlays\s*>\s*\.autoedit-modal-backdrop\s*{\s*pointer-events:\s*auto;/);
  const parts = await readFile(new URL("../src/features/content-factory/FactoryParts.tsx", import.meta.url), "utf8");
  assert.match(parts, /portalOverlay\(\s*<ModalLayer><div className="autoedit-modal-backdrop"/, "Modal renders into the overlay root");
});

test("a page opened again shows its last loaded data at once", async (t) => {
  // shared.ts listens for account changes on window; SSR has none, so give it an event target.
  const hadWindow = "window" in globalThis;
  if (!hadWindow) globalThis.window = new EventTarget();
  t.after(() => { if (!hadWindow) delete globalThis.window; });
  const ssr = await contentFactorySsr(t);
  const shared = await ssr.load("/src/features/content-factory/shared.ts");
  t.after(() => shared.clearPolledCache());
  let seen;
  function Probe({ cacheKey }) {
    seen = shared.usePolled(() => new Promise(() => {}), 0, cacheKey);
    return null;
  }
  ssr.render(createElement(Probe, { cacheKey: "avatars" }));
  assert.equal(seen.data, null);
  assert.equal(seen.loading, true, "nothing cached yet: show loading");
  shared.primePolledCache("avatars", [{ id: "a1" }]);
  ssr.render(createElement(Probe, { cacheKey: "avatars" }));
  assert.deepEqual(seen.data, [{ id: "a1" }]);
  assert.equal(seen.loading, false, "cached: no loading state, refresh runs in the background");
  ssr.render(createElement(Probe, {}));
  assert.equal(seen.data, null, "without a key nothing is shared");
  window.dispatchEvent(new Event("nexcut-account-changed"));
  ssr.render(createElement(Probe, { cacheKey: "avatars" }));
  assert.equal(seen.data, null, "switching accounts drops cached data");
});
