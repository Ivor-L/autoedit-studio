import assert from "node:assert/strict";
import { createElement } from "react";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

test("hub helpers map pages to hubs and remember the last tab per hub", async (t) => {
  const ssr = await contentFactorySsr(t);
  const hubs = await ssr.load("/src/features/autoedit/hubs.ts");
  assert.equal(hubs.hubOf("projects"), "factory");
  assert.equal(hubs.hubOf("scripts"), null, "文案 / 口播 / 成片 are steps of a project now");
  assert.equal(hubs.hubOf("presets"), "assets");
  assert.equal(hubs.hubOf("edit"), null, "smart edit is its own sidebar entry");
  assert.equal(hubs.hubOf("profiles"), "profiles", "Profiles owns an independent navigation destination");
  assert.equal(hubs.lastHubPage("profiles"), "profiles");
  const memory = new Map();
  const previous = globalThis.localStorage;
  globalThis.localStorage = { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, String(v)) };
  t.after(() => { if (previous === undefined) delete globalThis.localStorage; else globalThis.localStorage = previous; });
  assert.equal(hubs.lastHubPage("factory"), "inspiration", "a hub opens on its first tab");
  hubs.rememberHubPage("projects");
  hubs.rememberHubPage("materials");
  hubs.rememberHubPage("edit");
  assert.equal(hubs.lastHubPage("factory"), "inspiration", "a project detail does not become a hub landing tab");
  assert.deepEqual([...hubs.HUB_PAGES.factory], ["inspiration"], "the library has no redundant project tab");
  assert.equal(hubs.lastHubPage("assets"), "materials");
  memory.set("nexcut.hub.last.factory", "presets");
  assert.equal(hubs.lastHubPage("factory"), "inspiration", "a tab from another hub is ignored");
});

test("the sidebar account row shows avatar, name and live credits before the card opens", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { AccountBadge } = await ssr.load("/src/features/autoedit/AutoeditAccount.tsx");
  const { useAutoeditText } = await ssr.load("/src/features/autoedit/text.ts");
  let tx;
  function Probe() { tx = useAutoeditText(); return null; }
  ssr.render(createElement(Probe));
  const account = { billing: true, loggedIn: true, balance: 1234, user: { id: "u1", name: "剪辑师小林", avatar: "https://oss.atomx.top/a.png" } };
  const row = ssr.render(createElement(AccountBadge, { account, tx, onLogin() {}, onChanged() {}, variant: "sidebar" }));
  assert.match(row, /autoedit-account-chip is-sidebar/);
  assert.match(row, /<img src="https:\/\/oss.atomx.top\/a.png" alt=""\/>/);
  assert.match(row, /autoedit-account-chip-name">剪辑师小林</);
  assert.ok(row.includes("1,234") && row.includes("autoedit-account-balance"), "the row shows live credits without hover");
  assert.ok(!row.includes('role="dialog"'), "the card opens only on hover or click");
  const title = ssr.render(createElement(AccountBadge, { account, tx, onLogin() {}, onChanged() {} }));
  assert.match(title, /autoedit-account-balance/, "the title-bar badge keeps showing credits");
  assert.equal(ssr.render(createElement(AccountBadge, { account: { ...account, loggedIn: false }, tx, onLogin() {}, onChanged() {}, variant: "sidebar" })), "");
});

test("settings → plugins lists ready plugin panels and opens the marketplace", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { SettingsPluginsSection } = await ssr.load("/src/features/autoedit/SettingsPluginsSection.tsx");
  // During server rendering the store hook reads the initial state, so seed that.
  const initial = ssr.useAppStore.getInitialState();
  const previousPlugins = initial.plugins;
  t.after(() => { initial.plugins = previousPlugins; });
  Object.assign(initial, {
    plugins: [
      { id: "wechat.bot", name: "WeChat BOT", enabled: true, status: "ready", ui: { panel: "index.html", title: { "zh-CN": "微信 BOT", en: "WeChat BOT" } } },
      { id: "off.panel", name: "Off", enabled: false, status: "ready", ui: { panel: "index.html" } },
      { id: "no.panel", name: "No panel", enabled: true, status: "ready", ui: {} },
    ],
  });
  const html = ssr.render(createElement(SettingsPluginsSection));
  assert.match(html, /data-action="open-plugin-market"/);
  assert.match(html, /data-plugin="wechat.bot"[\s\S]*微信 BOT[\s\S]*data-action="open-plugin-panel"/);
  assert.ok(!html.includes("off.panel") && !html.includes("no.panel"), "only enabled plugins with a panel are listed");
  initial.plugins = [];
  assert.match(ssr.render(createElement(SettingsPluginsSection)), /没有带面板的插件/);
});
