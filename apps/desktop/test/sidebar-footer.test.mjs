import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { loadStyles } from "./helpers/styles.mjs";
import { createElement } from "react";
import { slotSsr } from "./helpers/slot-ssr.mjs";

const sidebarSource =
  (await readFile(new URL("../src/components/Sidebar.tsx", import.meta.url), "utf8")) +
  (await readFile(new URL("../src/components/SidebarNavigation.tsx", import.meta.url), "utf8"));
const footerSource = sidebarSource.slice(sidebarSource.indexOf("export function SidebarFooter"));
const globalStyles = await loadStyles();
const zhLocale = await readFile(
  new URL("../../../packages/i18n/src/locales/zh-CN/index.ts", import.meta.url),
  "utf8",
);
const enLocale = await readFile(
  new URL("../../../packages/i18n/src/locales/en/index.ts", import.meta.url),
  "utf8",
);

test("the sidebar footer uses the NexCut account instead of a fabricated local profile", () => {
  assert.match(footerSource, /<AccountSidebarRow \/>/);
  // The old invented local identity must not return alongside the real account.
  assert.doesNotMatch(sidebarSource, /footer-profile/);
  assert.doesNotMatch(sidebarSource, /profile-menu/);
  assert.doesNotMatch(sidebarSource, /sidebar-profile-menu/);
  assert.doesNotMatch(sidebarSource, /IconUser/);
  assert.doesNotMatch(globalStyles, /\.footer-profile/);
  assert.doesNotMatch(globalStyles, /\.profile-menu/);
  for (const locale of [zhLocale, enLocale]) {
    assert.doesNotMatch(locale, /localProfile:/);
    assert.doesNotMatch(locale, /openProfileMenu:/);
  }
});

test("footer keeps the account row, accessible Settings and an update-only version chip", () => {
  assert.deepEqual(
    [...footerSource.matchAll(/data-nav="([^"]+)"/g)].map((match) => match[1]),
    ["build", "settings"],
  );
  // The icon-only Settings entry keeps an accessible name and dialog state.
  assert.match(footerSource, /className=\{cx\("footer-settings", "footer-settings-icon", settingsOpen && "active"\)\}/);
  assert.match(footerSource, /ariaLabel=\{t\("nav\.settings"\)\}/);
  assert.match(footerSource, /aria-expanded=\{settingsOpen\}/);
  assert.match(footerSource, /aria-haspopup="dialog"/);
  assert.match(footerSource, /onClick=\{\(\) => openSettings\(\)\}/);
  assert.match(footerSource, /t\("nav\.settings"\)/);
  // The notification entry is gone from the sidebar (issue #2431).
  assert.doesNotMatch(sidebarSource, /NotificationCenter/);
  // Logs live in Settings → About; the footer stays down to daily controls.
  assert.doesNotMatch(sidebarSource, /openLogs/);
});

test("footer sits on the sidebar content grid without a hairline", () => {
  const block = globalStyles.match(/\.sidebar-footer\s*\{[^}]+\}/)?.[0] ?? "";
  // Zero side padding keeps the chip text and trailing icon aligned with the
  // nav rows that .sidebar-body already insets by 8px. D297: the footer is set
  // apart from the nav by `margin-top: auto` and its own padding, not a rule.
  assert.match(block, /padding:\s*7px 0 2px/);
  assert.doesNotMatch(block, /border-top/);
  assert.match(globalStyles, /\.footer-build\s*\{[^}]*padding:\s*5px 8px/s);
});

test("footer Settings entry shares the 32px control line", () => {
  const block = globalStyles.match(/\.footer-settings\s*\{[^}]+\}/)?.[0] ?? "";
  assert.match(block, /height:\s*32px/);
  assert.match(block, /transition:[^;]*var\(--motion-duration-fast\)/);
  assert.doesNotMatch(globalStyles, /\.footer-action\s*\{/);
});

test("build chip and its dot appear only for an actionable update", () => {
  assert.match(footerSource, /\{showBuildVersion && updateReady && \(/);
  assert.match(sidebarSource, /const update = useUpdateState\(\)/);
  assert.match(
    sidebarSource,
    /update\?\.status === "available" \|\| update\?\.status === "downloaded"/,
  );
  assert.match(sidebarSource, /className="footer-build-dot"/);
  // An actionable update routes to the Settings row that can act on it.
  assert.match(sidebarSource, /setSettingsAnchor\("updates\.title"\)/);
  assert.match(sidebarSource, /setSettingsTab\("about"\)/);
  assert.match(sidebarSource, /api\.updatesCheck\(\)/);
  const dot = globalStyles.match(/\.footer-build-dot\s*\{[^}]+\}/)?.[0] ?? "";
  assert.match(dot, /background:\s*var\(--ds-accent\)/);
});

test("footer renders Settings without an update and only shows authenticated account identity", async (t) => {
  const ssr = await slotSsr(t);
  const { useAppStore } = await ssr.load("/src/stores/app-store.ts");
  const { SidebarFooter } = await ssr.load("/src/components/SidebarNavigation.tsx");
  const { AccountBadge } = await ssr.load("/src/features/autoedit/AutoeditAccount.tsx");
  const { useAutoeditText } = await ssr.load("/src/features/autoedit/text.ts");
  Object.assign(useAppStore.getInitialState(), {
    settings: {}, settingsOpen: false, version: { version: "0.23.0" },
  });
  const footer = ssr.render(createElement(SidebarFooter));
  assert.match(footer, /autoedit-account-sidebar/);
  assert.match(footer, /data-nav="settings"/);
  const settingsButton = footer.match(/<button[^>]*data-nav="settings"[^>]*>/)?.[0] ?? "";
  assert.match(settingsButton, /aria-label="Settings"/);
  assert.match(settingsButton, /aria-haspopup="dialog"/);
  assert.match(settingsButton, /aria-expanded="false"/);
  assert.doesNotMatch(footer, /data-nav="build"|footer-build-dot|v0\.23\.0/);
  Object.assign(useAppStore.getInitialState(), { settingsOpen: true });
  assert.match(ssr.render(createElement(SidebarFooter)), /aria-expanded="true"/);

  let tx;
  function TextProbe() { tx = useAutoeditText(); return null; }
  ssr.render(createElement(TextProbe));
  const account = { billing: true, loggedIn: true, balance: 1234, user: { id: "fixture-user", name: "Fixture creator" } };
  const badge = (state) => ssr.render(createElement(AccountBadge, {
    account: state, tx, onLogin() {}, onChanged() {}, variant: "sidebar",
  }));
  assert.equal(badge(null), "");
  assert.equal(badge({ ...account, loggedIn: false }), "");
  assert.equal(badge({ ...account, billing: false }), "");
  const signedIn = badge(account);
  assert.match(signedIn, /aria-expanded="false" aria-haspopup="dialog" aria-label="Fixture creator · 1,234/);
  assert.match(signedIn, /autoedit-account-chip-name">Fixture creator</);
  assert.doesNotMatch(signedIn, /role="dialog"/);
  assert.match(signedIn, /autoedit-account-balance/);
  assert.ok(signedIn.includes("1,234"), "Live credits visible without opening a menu");
});
