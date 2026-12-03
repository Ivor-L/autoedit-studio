import assert from "node:assert/strict";
import { register } from "node:module";
import { readFile } from "node:fs/promises";
import test from "node:test";
register(new URL("./helpers/ts-import-hooks.mjs", import.meta.url));
const { createCatalogSlice } = await import("../src/stores/slices/catalog-slice.ts");
const { createCatalogRuntime } = await import("../src/stores/runtime/catalog-runtime.ts");
const { api } = await import("../src/lib/api.ts");
const provider = { id: "plugin:autoedit.studio:nexcut", enabled: true, hasSecret: true,
  models: [{ id: "chosen" }, { id: "other" }] };
function fixture() {
  const selection = { activeSessionId: "discussion", draftConfiguration: { modelId: "other", thinkingLevel: "high", fastMode: true },
    sessions: [{ id: "discussion", providerId: provider.id, modelId: "chosen", thinkingLevel: "medium", fastMode: true }],
    settings: { defaultModelId: "chosen", language: "en" } };
  let state = { ...selection, providers: [], providerModels: { old: [{ modelId: "old" }] } };
  const runtime = createCatalogRuntime();
  const slice = createCatalogSlice({ get: () => state,
    set: patch => { state = { ...state, ...(typeof patch === "function" ? patch(state) : patch) }; }, catalogRuntime: runtime });
  return { slice, runtime, selection, state: () => state };
}
test("account-ready refresh repairs an empty menu without replacing model/thinking/fast-mode or sessions", async t => {
  const f = fixture();
  t.mock.method(api, "listProviders", async () => ({ providers: [provider] }));
  for (const key of ["listSessions", "getSettings", "getOnboarding"]) {
    t.mock.method(api, key, async () => { throw Error("Catalog-only refresh must not read " + key); });
  }
  await f.slice.refreshModelCatalog(() => true);
  assert.deepEqual(f.state().providers, [provider]);
  assert.deepEqual(f.state().providerModels, {});
  for (const [key, value] of Object.entries(f.selection)) assert.equal(f.state()[key], value);
});
test("logout/account replacement and disposal reject a late account catalog", async t => {
  const f = fixture(); let resolve; let current = true;
  t.mock.method(api, "listProviders", () => new Promise(r => { resolve = r; }));
  const read = f.slice.refreshModelCatalog(() => current);
  current = false; resolve({ providers: [provider] }); await read;
  assert.deepEqual(f.state().providers, []);
});
test("a newer catalog refresh wins and invalidates old model discovery", async t => {
  const f = fixture(); const reads = [];
  t.mock.method(api, "listProviders", () => new Promise(r => reads.push(r)));
  const a = f.slice.refreshModelCatalog(() => true);
  const b = f.slice.refreshModelCatalog(() => true);
  reads[1]({ providers: [{ ...provider, hasSecret: false }] }); await b;
  reads[0]({ providers: [provider] }); await a;
  assert.equal(f.state().providers[0].hasSecret, false);
  assert.ok(f.runtime.providerGeneration() > 0);
});
test("failed catalog refresh preserves current catalog and surfaces its error", async t => {
  const f = fixture(); const before = f.state();
  t.mock.method(api, "listProviders", async () => { throw Error("Host unavailable"); });
  await assert.rejects(f.slice.refreshModelCatalog(() => true), /Host unavailable/);
  assert.equal(f.state().providers, before.providers);
  assert.equal(f.state().providerModels, before.providerModels);
});
test("the account catalog observer is keyed by readiness/identity, not balance polling", async () => {
  const source = await readFile(new URL("../src/features/app/useAccountModelCatalog.ts", import.meta.url), "utf8");
  const shell = await readFile(new URL("../src/features/app/AppShell.tsx", import.meta.url), "utf8");
  assert.match(source, /\[ready, accountKey, refreshModelCatalog\]/);
  assert.match(source, /current = false/);
  assert.match(shell, /useAccountModelCatalog\(ready, nexcutAccount.data\)/);
});
