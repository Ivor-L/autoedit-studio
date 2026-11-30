// Silent completion observer through real renderer engine IPC wiring; native edges are fake.
import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { LocalTranscriptionObserver } from "../../apps/desktop/src/features/content-factory/LocalTranscriptionObserver";
import { LOCAL_TRANSCRIPT_EVENT } from "../../apps/desktop/src/features/content-factory/localTranscription";
import { TopicSourceLink } from "../../apps/desktop/src/features/content-factory/TopicSourceLink";
import "../../apps/desktop/src/features/content-factory/content-factory.css";
import "../../apps/desktop/src/features/content-factory/discovery.css";

let completed = 0, changes = 0, fail = false;
let poll: (() => void) | null = null;
const calls: { path: string; method: string }[] = [];
const originalInterval = window.setInterval;
window.setInterval = ((callback: TimerHandler, delay?: number) => {
  if (delay === 5000 && typeof callback === "function") poll = callback as () => void;
  return originalInterval(callback, delay);
}) as typeof window.setInterval;
window.addEventListener(LOCAL_TRANSCRIPT_EVENT, () => { changes++; });
window.piDesktop = { platform: "darwin", engineBridge: true, on() { return () => {}; }, async invoke(channel: string, input: unknown) {
  if (channel === "pi-desktop/nexcut/engine/cancel") return { ok: true, data: undefined };
  if (channel !== "pi-desktop/nexcut/engine/request") throw new Error("Unexpected IPC");
  const request = input as { path: string; method: string };
  calls.push(request);
  if (request.path !== "/api/transcriptions" || request.method !== "GET") throw new Error("UI must not prepare/download/claim models");
  const state = { version: 1, execution: "local", enabled: true, paused: false, model: { ready: true, preparing: false, backend: "mlx-whisper", modelId: "whisper-large-v3-turbo" }, pendingCount: 0, completedCount: completed, failedCount: 0, current: null };
  return { ok: true, data: { status: fail ? 503 : 200, body: JSON.stringify(state), contentType: "application/json" } };
} } as unknown as typeof window.piDesktop;
window.fetch = async () => { throw new Error("Forbidden real HTTP"); };
await i18n.use(initReactI18next).init({ lng: "zh-CN", fallbackLng: "en", resources: { "zh-CN": { translation: {} }, en: { translation: {} } } });
const root = createRoot(document.getElementById("root")!);
function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
async function until(check: () => unknown, message: string) { const end = Date.now() + 5000; while (!check()) { if (Date.now() > end) throw new Error(message); await new Promise(resolve => requestAnimationFrame(resolve)); } }
let key = 0;
const render = () => flushSync(() => root.render(<main style={{ padding: 20 }}><h1>内容工厂</h1><LocalTranscriptionObserver key={++key} /><p>选择素材，直接开始创作</p></main>));
(window as unknown as { localProbe: () => Promise<unknown> }).localProbe = async () => {
  render(); await until(() => calls.length === 1 && poll, "silent status read");
  await new Promise(resolve => requestAnimationFrame(resolve));
  assert(!document.querySelector('[data-local-transcription]') && !document.querySelector('button') && !document.body.innerText.includes("准备模型"), "no setup/status UI");
  const before = calls.length; completed = 1; poll!();
  await until(() => changes === 1, "completion refresh");
  assert(calls.length === before + 1, "bounded read-only status poll");
  fail = true; poll!(); await until(() => calls.length === before + 2, "silent failure read");
  await new Promise(resolve => requestAnimationFrame(resolve));
  assert(!document.querySelector('[role="alert"]') && !document.querySelector('button'), "failure does not open dialogs or setup UI");
  fail = false; window.dispatchEvent(new Event("nexcut-account-changed"));
  await until(() => calls.length >= before + 3, "account refresh");
  assert(calls.every(call => call.method === "GET" && call.path === "/api/transcriptions"), "no mutation or model preparation from UI");
  return { noRealNetwork: true, actions: 0, completedRefresh: changes };
};
(window as unknown as { localScreenshot: (mode: string) => Promise<void> }).localScreenshot = async mode => {
  fail = mode === "failed"; completed = 2;
  await i18n.changeLanguage(mode === "english" ? "en" : "zh-CN"); render();
  await new Promise(resolve => requestAnimationFrame(resolve));
};
