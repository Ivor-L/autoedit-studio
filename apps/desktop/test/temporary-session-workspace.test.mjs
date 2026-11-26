import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

const [chatSurface, en, zh] = await Promise.all([
  read("../src/components/ChatSurface.tsx"),
  read("../../../packages/i18n/src/locales/en/index.ts"),
  read("../../../packages/i18n/src/locales/zh-CN/index.ts"),
]);

test("temporary empty home keeps session isolation beneath NexCut's fixed creator title", () => {
  assert.match(chatSurface, /activeSessionId[\s\S]*sessions\.find/);
  assert.match(
    chatSurface,
    /const isTemporarySession = Boolean\([\s\S]*!activeSession\.projectPath\?\.trim\(\)/,
  );
  assert.match(chatSurface, /data-home-session-kind/);
  assert.match(chatSurface, /!isRemoteSession\(activeSession\) && !activeSession\.projectPath\?\.trim\(\)/);
  assert.match(chatSurface, /<h1>\s*<AutoeditHomeTitle \/>\s*<\/h1>/);
  assert.match(chatSurface, /<AutoeditQuickActions \/>/);
  assert.doesNotMatch(chatSurface, /HomeProjectSwitcher|t\("chat\.emptyTitleTemporary"\)/);
  assert.doesNotMatch(
    chatSurface,
    /empty-hero-subtitle|emptySubtitle(?:Temporary)?/,
  );
  assert.match(
    chatSurface,
    /heroProject \? "project" : isTemporarySession \? "temporary" : "empty"/,
  );
  assert.match(en, /emptyTitleTemporary:/);
  assert.doesNotMatch(en, /emptySubtitle(?:Temporary)?:/);
  assert.match(zh, /emptyTitleTemporary:/);
  assert.doesNotMatch(zh, /emptySubtitle(?:Temporary)?:/);
});
