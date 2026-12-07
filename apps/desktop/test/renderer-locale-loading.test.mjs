import assert from "node:assert/strict";
import { register } from "node:module";
import i18n from "i18next";
import test from "node:test";

register(new URL("./helpers/ts-import-hooks.mjs", import.meta.url));

const { catalogs, flattenCatalog } = await import("@pi-desktop/i18n");
const { applyAppLanguage, resolveAppLanguage } = await import("../src/lib/renderer-language.ts");
const { loadRendererCatalog, loadRendererResources } = await import("../src/lib/renderer-catalogs.ts");

test("renderer locale resources load English fallback and the selected catalog", async () => {
  const resources = await loadRendererResources("zh-CN");

  assert.equal(
    resources.en.translation["app.starting"],
    catalogs.en.app.starting,
  );
  assert.equal(
    resources["zh-CN"].translation["app.starting"],
    catalogs["zh-CN"].app.starting,
  );
  assert.deepEqual(await loadRendererCatalog("zh-CN"), catalogs["zh-CN"]);
});

test("changing the renderer language loads its catalog before switching", async (t) => {
  const previousDocument = globalThis.document;
  globalThis.document = { documentElement: { lang: "en" } };
  t.after(() => {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  });

  await i18n.init({
    lng: "en",
    fallbackLng: "en",
    resources: {
      en: { translation: flattenCatalog(catalogs.en) },
    },
    interpolation: { escapeValue: false },
  });

  await applyAppLanguage("zh-CN");

  assert.equal(i18n.language, "zh-CN");
  assert.equal(i18n.t("app.starting"), catalogs["zh-CN"].app.starting);
  assert.equal(globalThis.document.documentElement.lang, "zh-CN");
});

test("auto loads the OS preferred catalog while manual language stays authoritative", async (t) => {
  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  const { getSystemLocale } = await import("../electron/main/system-locale.ts");
  globalThis.window = {
    piDesktop: {
      locale: getSystemLocale({
        getPreferredSystemLanguages: () => ["zh-Hans-CN", "en-US"],
        getLocale: () => "en-US",
      }),
    },
  };
  globalThis.document = { documentElement: { lang: "en" } };
  t.after(() => {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  });

  await i18n.init({
    lng: "en",
    fallbackLng: "en",
    resources: { en: { translation: flattenCatalog(catalogs.en) } },
    interpolation: { escapeValue: false },
  });

  for (const language of [undefined, "auto"]) {
    assert.equal(resolveAppLanguage(language), "zh-CN");
    await applyAppLanguage(language);
    assert.equal(i18n.language, "zh-CN");
    assert.equal(i18n.t("app.starting"), catalogs["zh-CN"].app.starting);
    assert.equal(globalThis.document.documentElement.lang, "zh-CN");
  }
  for (const language of ["en", "fr", "zh-TW"]) {
    assert.equal(resolveAppLanguage(language), language);
    await applyAppLanguage(language);
    assert.equal(i18n.language, language);
    assert.equal(i18n.t("app.starting"), catalogs[language].app.starting);
    assert.equal(globalThis.document.documentElement.lang, language);
  }
  await applyAppLanguage("auto");
  assert.equal(i18n.language, "zh-CN");
});
