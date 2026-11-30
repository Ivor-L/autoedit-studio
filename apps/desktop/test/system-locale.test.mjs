import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  getSystemLocale,
  resolveApplicationLocale,
} from "../electron/main/system-locale.ts";

const mismatchedSystem = {
  getPreferredSystemLanguages: () => ["zh-Hans-CN", "en-US"],
  getLocale: () => "en-US",
};

test("OS preferred language wins over Electron's application locale", () => {
  assert.equal(getSystemLocale(mismatchedSystem), "zh-Hans-CN");
  assert.equal(getSystemLocale({
    getPreferredSystemLanguages: () => ["fr-CA", "de-DE"],
    getLocale: () => { throw new Error("fallback must not be read"); },
  }), "fr-CA");
  // Selection follows OS order, not the first language with a shipped catalog.
  assert.equal(getSystemLocale({
    getPreferredSystemLanguages: () => ["ja-JP", "fr-FR"],
    getLocale: () => "en-US",
  }), "ja-JP");
});

test("locale discovery skips malformed entries and normalizes native tags", () => {
  assert.equal(getSystemLocale({
    getPreferredSystemLanguages: () => [null, "", "bad tag", "zh_Hant_TW", "en-US"],
  }), "zh-Hant-TW");
});

for (const [name, preferred] of [
  ["unavailable", undefined],
  ["empty", () => []],
  ["invalid", () => [null, "", "bad tag"]],
  ["malformed response", () => "fr-FR"],
  ["throwing", () => { throw new Error("OS lookup failed"); }],
]) {
  test(`${name} preferred languages safely fall back to getLocale`, () => {
    assert.equal(getSystemLocale({
      getPreferredSystemLanguages: preferred,
      getLocale: () => "pt_BR",
    }), "pt-BR");
  });
}

for (const fallback of [undefined, () => "", () => "bad tag", () => null,
  () => { throw new Error("locale lookup failed"); }]) {
  test("missing or unusable locale APIs retain the English fallback", () => {
    assert.equal(getSystemLocale({ getLocale: fallback }), "en-US");
  });
}

test("locale discovery is not cached before the OS API becomes usable", () => {
  let ready = false;
  const source = {
    getPreferredSystemLanguages: () => ready ? ["de-DE"] : [],
    getLocale: () => "en-US",
  };
  assert.equal(getSystemLocale(source), "en-US");
  ready = true;
  assert.equal(getSystemLocale(source), "de-DE");
});

test("auto and absent settings follow the OS, but manual language never reads it", () => {
  for (const language of ["auto", undefined, null, ""]) {
    assert.equal(resolveApplicationLocale(language, mismatchedSystem), "zh-Hans-CN");
  }
  let systemReads = 0;
  const unavailableSystem = {
    getPreferredSystemLanguages: () => { systemReads++; throw new Error("OS unavailable"); },
    getLocale: () => { systemReads++; throw new Error("locale unavailable"); },
  };
  for (const language of ["en", "fr", "zh-TW", "pt-BR"]) {
    assert.equal(resolveApplicationLocale(language, unavailableSystem), language);
  }
  assert.equal(systemReads, 0, "manual language must not consult OS detection");
});

for (const file of [
  "bootstrap/window.ts",
  "bootstrap/launcher.ts",
  "computer-use/cursor-overlay.ts",
  "live-voice/widget-window.ts",
]) {
  test(`${file} passes OS preferences to the sandboxed renderer`, async () => {
    const source = await readFile(new URL(`../electron/main/${file}`, import.meta.url), "utf8");
    const expression = source.match(/`--pi-desktop-locale=\$\{([^}]+)\}`/)?.[1];
    assert.ok(expression, "the preload needs a synchronous locale argument");
    // Execute the real creation-argument expression with an injected Electron port.
    const locale = new Function("app", "getSystemLocale", `return ${expression};`)(
      mismatchedSystem, getSystemLocale,
    );
    assert.equal(locale, "zh-Hans-CN");
  });
}

test("native menus and early recovery dialogs share system-locale resolution", async () => {
  for (const file of [
    "bootstrap/startup.ts",
    "bootstrap/app-lifecycle.ts",
    "storage/bootstrap.ts",
    "storage/startup-recovery.ts",
  ]) {
    const source = await readFile(new URL(`../electron/main/${file}`, import.meta.url), "utf8");
    assert.doesNotMatch(source, /app\.getLocale\s*\(/, file);
    assert.match(source, /getSystemLocale\(app\)/, file);
    if (file === "bootstrap/app-lifecycle.ts") {
      assert.match(source, /resolveApplicationLocale\(settings\?\.language, app\)/);
    }
  }
});
