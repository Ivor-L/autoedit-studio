import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { DiscoveryWorkspace, type DiscoveryView } from "../../apps/desktop/src/features/content-factory/DiscoveryWorkspace";
import { api } from "../../apps/desktop/src/lib/api";
import { ACCOUNT_EVENT } from "../../apps/desktop/src/features/autoedit/AutoeditAccount";
import "../../apps/desktop/src/features/autoedit/autoedit.css";
import "../../apps/desktop/src/features/content-factory/content-factory.css";

const failures: string[] = [], requests: string[] = [];
window.addEventListener("error", event => failures.push(event.message));
window.addEventListener("unhandledrejection", event => failures.push(String(event.reason)));
let user: string | null = "synthetic-account-A", transcriptions = 0, mutationCount = 0;
const listeners = new Map<string, Set<EventListenerOrEventListenerObject>>();
const add = window.addEventListener.bind(window), remove = window.removeEventListener.bind(window);
window.addEventListener = ((type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) => {
  if (type === ACCOUNT_EVENT) { const set = listeners.get(type) ?? new Set(); set.add(listener); listeners.set(type, set); }
  add(type, listener, options);
}) as typeof window.addEventListener;
window.removeEventListener = ((type: string, listener: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions) => {
  listeners.get(type)?.delete(listener); remove(type, listener, options);
}) as typeof window.removeEventListener;
const direction = () => ({ direction: null, suggestedProfile: { name: user ?? "Signed out" }, radarConfig: { keywords: [], creators: [], platforms: [], schedule: "manual" } });
const local = { version: 1, execution: "local", enabled: true, paused: false, model: { ready: true, preparing: false, backend: "fixture", modelId: "fixture" }, pendingCount: 0, completedCount: 0, failedCount: 0, current: null };
Object.assign(api, {
  nexcutAccountStatus: async () => ({ loggedIn: !!user, user: user ? { id: user } : null }),
  listNexcutStyles: async () => [],
});
window.piDesktop = { platform: "darwin", engineBridge: true, on: () => () => {}, async invoke(channel: string, request: { path?: string; method?: string }) {
  if (channel !== "pi-desktop/nexcut/engine/request") throw new Error(`Unexpected fixture IPC ${channel}`);
  if ((request.method ?? "GET") !== "GET") { mutationCount++; throw new Error("Mutation forbidden"); }
  const path = request.path ?? ""; requests.push(path);
  let data: unknown;
  if (path === "/api/transcriptions") { transcriptions++; data = local; }
  else if (path === "/api/cloud/content/direction") data = { ok: true, data: direction() };
  else if (path.includes("/topics/batches/latest")) data = { ok: true, data: { batch: null } };
  else if (path.includes("/topics/library?")) data = { ok: true, data: { items: [], nextCursor: null } };
  else if (path.includes("/calendar?")) data = { ok: true, data: { items: [], workerAvailable: false, productionAvailable: false } };
  else throw new Error(`Unexpected fixture read ${path}`);
  return { ok: true, data: { status: 200, contentType: "application/json", body: JSON.stringify(data) } };
} } as unknown as typeof window.piDesktop;
window.fetch = (async () => { throw new Error("Real network forbidden"); }) as typeof fetch;
await i18n.use(initReactI18next).init({ lng: "en", resources: { en: { translation: {} }, "zh-CN": { translation: {} } }, interpolation: { escapeValue: false } });
const root = createRoot(document.getElementById("root")!);
function Surface() {
  const [view, setView] = useState<DiscoveryView>("projects");
  return <main className="route-scroll" style={{ height: "100vh" }}><div className="page-frame">
    <DiscoveryWorkspace view={view} onViewChange={setView} onOpenRadar={() => setView("radar")} onCreateTopic={async () => { throw new Error("Creation forbidden"); }} existingTopics={[]}>
      <p data-manual-work>Manual work remains available</p>
    </DiscoveryWorkspace>
  </div></main>;
}
const render = () => flushSync(() => root.render(<Surface />));
const until = async (fn: () => unknown, note: string) => { const end = Date.now() + 6000; while (!fn()) { if (Date.now() > end) throw new Error(`Timeout ${note}`); await new Promise(requestAnimationFrame); } };
const check = (value: unknown, note: string) => { if (!value) throw new Error(note); };
const click = (selector: string) => { const node = document.querySelector<HTMLButtonElement>(selector); check(node, `Missing ${selector}`); flushSync(() => node!.click()); };
render();
Object.assign(window, { discoveryKeys: {
  async probe() {
    await until(() => !document.querySelector<HTMLButtonElement>('[data-action="edit-direction"]')?.disabled && transcriptions > 0, "account and direction loaded");
    check(document.querySelectorAll("[data-manual-work]").length === 1, "manual work visible once");
    const count = listeners.get(ACCOUNT_EVENT)?.size;
    check(count === 2, "one account reader and one transcription observer");
    click('[data-action="edit-direction"]'); await until(() => document.querySelector('[data-direction-field="name"]'), "editor opens");
    const input = document.querySelector<HTMLInputElement>('[data-direction-field="name"]')!;
    check(input.value === "synthetic-account-A", "original account direction");
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    setter.call(input, "Unsaved preference"); input.dispatchEvent(new Event("input", { bubbles: true }));
    await new Promise(requestAnimationFrame);
    click('[data-action="close-direction"]'); click('[data-action="edit-direction"]');
    check(document.querySelector<HTMLInputElement>('[data-direction-field="name"]')?.value === "Unsaved preference", "same-account editor draft retained");
    user = "synthetic-account-B"; window.dispatchEvent(new Event(ACCOUNT_EVENT));
    await until(() => !document.querySelector('[data-direction-editor]') && !document.querySelector<HTMLButtonElement>('[data-action="edit-direction"]')?.disabled, "account switch resets editor");
    click('[data-action="edit-direction"]');
    await until(() => document.querySelector<HTMLInputElement>('[data-direction-field="name"]')?.value === "synthetic-account-B", "new account direction");
    check(listeners.get(ACCOUNT_EVENT)?.size === count, "account switch does not multiply observers");
    click('[data-action="close-direction"]');
    const tabs = [...document.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    for (const index of [1, 2, 0]) { flushSync(() => tabs[index].click()); await new Promise(requestAnimationFrame); }
    check(document.querySelectorAll("[data-manual-work]").length === 1, "view switch preserves manual work");
    user = null; window.dispatchEvent(new Event(ACCOUNT_EVENT));
    await until(() => listeners.get(ACCOUNT_EVENT)?.size === 1, "logout removes transcription observer");
    user = "synthetic-account-B"; window.dispatchEvent(new Event(ACCOUNT_EVENT));
    await until(() => listeners.get(ACCOUNT_EVENT)?.size === 2 && !document.querySelector<HTMLButtonElement>('[data-action="edit-direction"]')?.disabled, "login restores one observer");
    check(!mutationCount && failures.length === 0, failures.join("\n"));
    return { mutationCount, transcriptions, accountListeners: count, failures, requests: requests.length };
  },
  async show(language: string) { await i18n.changeLanguage(language); render(); click('[data-action="edit-direction"]'); await until(() => document.querySelector('[data-direction-editor]'), "localized editor"); },
} });
