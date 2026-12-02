import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { IPC } from "@pi-desktop/shared";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { catalogs } from "@pi-desktop/i18n";
import { api } from "../src/lib/api";
import { useAppStore } from "../src/stores/app-store";
import { StyleLearningPanel } from "../src/features/content-factory/StyleLearningPanel";
import { setProfileScope } from "../src/features/content-factory/profileScope";
import "../src/features/content-factory/content-factory.css";
import "../src/styles/tokens.css";
import "../src/styles/ui-kit.css";

// Real public component, API wrappers, store/actions, SessionPane and shared Composer.
// Only preload IPC/HTTP edges are mocked; the adoption helper is never imported.
const check = (value, message) => { if (!value) throw Error("P2.5: " + message); };
const sleep = (ms = 30) => new Promise(resolve => setTimeout(resolve, ms));
const wait = async (predicate, label, timeout = 4000) => {
  const end = performance.now() + timeout;
  while (!predicate()) { if (performance.now() > end) throw Error("P2.5: Timed out: " + label); await sleep(15); }
};
const find = selector => { const node = document.querySelector(selector); check(node, "Missing " + selector); return node; };
const calls = [], prompts = [], sessions = [], unexpected = [], intervalDelays = [];
const nativeInterval = window.setInterval.bind(window);
window.setInterval = ((fn, delay, ...args) => { intervalDelays.push(Number(delay)); return nativeInterval(fn, delay, ...args); });
const empty = () => ({ version: 1, adjustments: [], corpus: [], editSignals: [], acknowledgedProjects: [], lastDistilledAt: null, distilledCorpusIds: [], candidate: null, versions: [] });
let learning = empty(), owner = "owner", proposeMode = "ok", confirmMode = "ok", releasePropose;
const proposal = { rule: "Spoken script: open with a concrete result, not a rhetorical question.", kind: "sentence", example: { before: "Did you know?", after: "The measured result is 12 seconds." } };
const refId = "assistant-rule:0", ruleId = "persisted-rule";
const ok = data => ({ ok: true, data: structuredClone(data) });
const commands = action => calls.filter(call => call.channel === IPC.invoke.nexcutStyleLearning && call.args[1].action === action).map(call => call.args[1]);
const kept = () => learning.adjustments.filter(row => row.stage === "kept");
window.piDesktop = { platform: "darwin", on: () => () => {}, invoke: async (channel, ...args) => {
  calls.push({ channel, args: structuredClone(args), owner });
  if (channel === IPC.invoke.nexcutAccountStatus) return ok({ loggedIn: true, user: { id: owner } });
  if (channel === IPC.invoke.nexcutStyleLearning) {
    const [name, command] = args; check(name === "voice", "Only selected style accessed");
    if (command.action === "read") return ok(learning);
    if (command.action === "bind-session") { learning = { ...learning, sessionId: command.sessionId, sessionAccountId: command.accountId, sessionWorkspacePath: command.workspacePath }; return ok(learning); }
    if (command.action === "propose-adjustment") {
      const input = command.input;
      check(input.refId === refId && input.rule === proposal.rule && input.kind === proposal.kind && input.source === "style-chat" && input.scope === "all" && input.platform === "" && JSON.stringify(input.example) === JSON.stringify(proposal.example), "Proposal preserves exact assistant rule and stable evidence");
      if (proposeMode === "402" || proposeMode === "timeout") throw Error(proposeMode === "402" ? "402 insufficient credits" : "Controlled request timeout");
      if (proposeMode === "malformed") return ok({ ...learning, adjustments: [{ id: "unrelated-rule", ...proposal, source: "style-chat", scope: "all", stage: "observed", evidence: [{ refId: "another-message:0", platform: "", at: "2026-12-01" }], createdAt: "2026-12-01", updatedAt: "2026-12-01" }] });
      const existing = learning.adjustments.find(row => row.id === ruleId);
      const row = { id: ruleId, ...structuredClone(proposal), source: "style-chat", scope: "all", stage: existing?.stage ?? "observed", evidence: [{ refId: input.refId, platform: input.platform, at: "2026-12-01" }], createdAt: "2026-12-01", updatedAt: "2026-12-01" };
      learning = { ...learning, adjustments: [...learning.adjustments.filter(item => item.id !== ruleId), row] };
      if (proposeMode === "hold") { const snapshot = structuredClone(learning); return new Promise(resolve => { releasePropose = () => resolve(ok(snapshot)); }); }
      return ok(learning);
    }
    if (command.action === "set-adjustment") {
      check(command.id === ruleId && command.stage === "kept" && command.confirmed === true, "Only acknowledged rule explicitly confirmed");
      if (confirmMode === "402" || confirmMode === "timeout") throw Error(confirmMode === "402" ? "402 insufficient credits" : "Controlled confirmation timeout");
      if (confirmMode === "malformed") return ok({ ...learning, adjustments: learning.adjustments.map(row => ({ ...row, stage: "observed" })) });
      learning = { ...learning, adjustments: learning.adjustments.map(row => row.id === command.id ? { ...row, stage: "kept" } : row) }; return ok(learning);
    }
  }
  if (channel === IPC.invoke.sessionCreate) {
    const input = args[0]; check(input.title === "voice" && input.permissionMode === "ask" && input.projectPath === "/fixture/style-work", "Discussion creates scoped session");
    const session = { ...input, id: "style-session", source: "desktop", createdAt: "2026-12-01", updatedAt: "2026-12-01", messageCount: 0, messages: [] }; sessions.push(session); return ok({ session });
  }
  if (channel === IPC.invoke.sessionList) return ok({ sessions: sessions.map(({ messages, ...summary }) => ({ ...summary, messageCount: messages.length })), runningSessionIds: [] });
  if (channel === IPC.invoke.sessionGet) return ok({ session: sessions.find(session => session.id === args[0].id) ?? null });
  if (channel === IPC.invoke.sessionConfigure) { const session = sessions.find(item => item.id === args[0]); Object.assign(session, args[1]); return ok({ session }); }
  if (channel === IPC.invoke.agentPrompt) { prompts.push(structuredClone(args[0])); return ok({ accepted: true, turnId: "fixture-turn" }); }
  if (channel === IPC.invoke.plansPending) return ok({ plans: [], state: "inactive" });
  if (channel === IPC.invoke.pendingInteractive) return ok({ asks: [], permissions: [] });
  if (channel === IPC.invoke.todosGet) return ok({ sessionId: args[0].sessionId, todos: [], revision: 0 });
  if (channel === IPC.invoke.agentQueueList) return ok({ entries: [] });
  if (channel === IPC.invoke.backgroundTasksList) return ok({ tasks: [] });
  if (channel === IPC.invoke.modesRunGet) return ok({ run: null });
  if (channel === IPC.invoke.liveVoiceStatus) return ok({ status: "unavailable", available: false });
  if (channel === IPC.invoke.settingsGet) return ok({ enterToSend: true });
  if (channel === IPC.invoke.nexcutFactoryLoad) return ok(null);
  unexpected.push("IPC:" + channel); throw Error("Unexpected IPC boundary: " + channel);
} };
window.fetch = async (input, init = {}) => {
  const path = new URL(String(input)).pathname, method = init.method ?? "GET";
  if (path === "/api/presets" && method === "GET") return new Response("[]");
  if (path === "/api/cloud/content/profiles" && method === "GET") return new Response(JSON.stringify({ ok: true, data: { profiles: [], defaultProfileId: "profile" } }));
  unexpected.push(method + ":" + path); throw Error("Unexpected HTTP boundary: " + path);
};
await i18n.use(initReactI18next).init({ lng: "en", resources: { en: { translation: catalogs.en }, "zh-CN": { translation: catalogs["zh-CN"] } }, interpolation: { escapeValue: false } });
setProfileScope("owner", "profile", "profile");
useAppStore.setState({ page: "styles", workspace: { path: "/fixture/style-work", name: "Offline styles" }, activeProjectPath: "/fixture/style-work", activeSessionId: undefined,
  providers: [{ id: "offline", name: "Offline fixture", enabled: true, authKind: "none", supportedThinkingLevels: ["off"], defaultModelId: "fixture-model", models: [{ id: "fixture-model", name: "Offline model", thinkingLevels: ["off"] }] }],
  draftConfiguration: { providerId: "offline", modelId: "fixture-model" }, providerModels: {}, settings: { defaultProviderId: "offline", defaultModelId: "fixture-model", enterToSend: true }, recentModels: [], messages: [], plugins: [],
});
const actionNames = ["sendPrompt", "selectSession", "refreshSessions", "handleAgentEvent"];
const realActions = actionNames.map(key => useAppStore.getState()[key]), realLearningApi = api.nexcutStyleLearning, realPromptApi = api.prompt;
const dna = Object.fromEntries(["languageDna", "structurePatterns", "cognitiveFramework", "materialStrategy", "visualStyleGuide", "writingDna"].map(key => [key, "Original offline " + key]));
const root = createRoot(document.getElementById("root"));
function App() { return <main className="fixture-shell"><div className="fixture-content"><StyleLearningPanel name="voice" profile={dna} onProfileChanged={() => { throw Error("Rule adoption cannot change DNA"); }} /></div></main>; }
const proposalButton = () => document.querySelector('.cf-style-proposal button');
const ruleNode = () => document.querySelector('[data-adjustment="' + ruleId + '"]');
const adoptLabel = () => i18n.language.startsWith("zh") ? "采用" : "Adopt";
const adoptedLabel = () => i18n.language.startsWith("zh") ? "已采用" : "Adopted";
function emit(event) { useAppStore.getState().handleAgentEvent({ sessionId: "style-session", ts: Date.now(), event }); }
async function start(language = "en") {
  await i18n.changeLanguage(language); document.documentElement.lang = language;
  flushSync(() => root.render(<App />));
  await wait(() => document.querySelector('.cf-style-learning-main > header button:not(:disabled)'), "Actual Adjust style button ready");
  find('.cf-style-learning-main > header button').click();
  await wait(() => document.querySelector('.cf-style-discussion .composer-input'), "Real shared Composer and discussion mounted");
  check(document.querySelector('.cf-style-discussion .session-pane'), "Real SessionPane mounted");
  check(useAppStore.getState().activeSessionId === "style-session" && learning.sessionAccountId === "owner" && sessions.length === 1, "Public discussion button binds account and session");
  check(prompts.length === 0 && !commands("propose-adjustment").length, "Opening discussion is free and never adopts");
  const message = { id: "assistant-rule", role: "assistant", status: "streaming", content: '```nexcut-style\n' + JSON.stringify(proposal) + '\n```', createdAt: "2026-12-01" };
  sessions[0].messages.push({ ...message, status: "complete" });
  emit({ type: "message_start", message }); await sleep(); check(!proposalButton(), "Streaming assistant proposal remains non-actionable");
  emit({ type: "message_end", message: { ...message, status: "complete" } });
  await wait(() => proposalButton(), "Completed assistant rule proposal rendered");
  check(proposalButton().textContent === adoptLabel() && !proposalButton().disabled && kept().length === 0, "Preview is not adopted before explicit click");
}
async function adopt() {
  const button = proposalButton(); check(button && !button.disabled, "Public proposal Adopt enabled"); button.click();
  await wait(() => !proposalButton()?.disabled || document.querySelector('[role="alert"]'), "Adoption settles"); await sleep();
}
function assertAdopted() {
  const node = ruleNode();
  check(node && node.querySelector('.cf-meta')?.textContent.includes(adoptedLabel()), "one proposal Adopt visibly shows Adopted on the rule without a second Adopt");
  check(![...node.querySelectorAll('button')].some(button => button.textContent === adoptLabel()), "Adopted rule never needs a second Adopt");
  check(kept().length === 1 && learning.adjustments.length === 1 && kept()[0].id === ruleId, "Exactly one persisted kept rule");
  check(commands("set-adjustment").length > 0 && commands("set-adjustment").every(cmd => cmd.id === ruleId && cmd.stage === "kept" && cmd.confirmed === true), "Explicit adoption confirms exact acknowledged rule");
}
function verify(expectedPrompts = 0) {
  check(prompts.length === expectedPrompts, "Adopt alone never starts a paid model prompt"); check(sessions.length === 1, "Adoption creates no second model session");
  check(!unexpected.length, "Unexpected boundaries: " + unexpected.join(", ")); check(!intervalDelays.includes(30000), "No thirty-second filesystem polling");
  check(api.nexcutStyleLearning === realLearningApi && api.prompt === realPromptApi && actionNames.every((name, index) => useAppStore.getState()[name] === realActions[index]), "API wrappers and app-store actions remain real");
}
window.styleLearningProbe = async scenario => {
  await start();
  if (scenario === "adopt" || scenario === "composer") {
    await adopt(); assertAdopted();
    check(commands("propose-adjustment").length === 1 && commands("set-adjustment").length === 1, "One Adopt performs one propose followed by one confirmation");
    if (scenario === "composer") {
      verify(); const input = find('.cf-style-discussion .composer-input'); input.focus();
      input.textContent = "Please show two concrete openings.";
      input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: input.textContent })); await sleep();
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", bubbles: true }));
      await wait(() => prompts.length === 1, "Explicit real shared Composer submits through sendPrompt");
      check(prompts[0].sessionId === "style-session" && prompts[0].content.includes("STYLE_USER_REQUEST:\n\nPlease show two concrete openings.") && prompts[0].content.includes(proposal.rule), "Composer uses scoped discussion with adopted rule context");
    }
  } else if (["402", "timeout", "malformed-proposal", "confirmation-402", "confirmation-timeout", "malformed-confirmation"].includes(scenario)) {
    if (scenario.startsWith("confirmation-")) confirmMode = scenario.slice("confirmation-".length);
    else if (scenario === "malformed-confirmation") confirmMode = "malformed";
    else proposeMode = scenario === "malformed-proposal" ? "malformed" : scenario;
    await adopt();
    await wait(() => document.querySelector('[role="alert"]'), "Failure is visibly retryable instead of adopted");
    check(!kept().length && !ruleNode()?.querySelector('.cf-meta')?.textContent.includes(adoptedLabel()), "Failed acknowledgement cannot claim Adopted");
    if (scenario === "malformed-proposal" || scenario === "402" || scenario === "timeout") check(commands("set-adjustment").length === 0, "Unacknowledged or unrelated proposal must never be confirmed");
    const first = commands("propose-adjustment")[0].input.refId, before = commands("propose-adjustment").length;
    await sleep(120); check(commands("propose-adjustment").length === before, "No automatic paid or adoption retry");
    proposeMode = confirmMode = "ok"; await adopt(); assertAdopted();
    check(commands("propose-adjustment").length === 2 && commands("propose-adjustment").every(cmd => cmd.input.refId === first) && first === refId, "Explicit retry reuses same proposal refId without duplicate evidence");
    check(kept()[0].evidence.length === 1, "Retries keep one stable evidence entry");
  } else if (["duplicate", "late-account", "late-account-silent", "late-unmount"].includes(scenario)) {
    proposeMode = "hold"; const button = proposalButton(); button.click(); if (scenario === "duplicate") button.click();
    await wait(() => releasePropose, "Proposal waits for real IPC acknowledgement");
    check(commands("propose-adjustment").length === 1 && commands("set-adjustment").length === 0 && !kept().length, "Duplicate click and pending propose cannot confirm early");
    if (scenario.startsWith("late-account")) { owner = "other-owner"; if (scenario === "late-account") { setProfileScope(owner, "other-profile", "other-profile"); window.dispatchEvent(new Event("nexcut-account-changed")); } }
    if (scenario === "late-unmount") flushSync(() => root.render(<div data-unmounted />));
    releasePropose(); await sleep(180);
    if (scenario === "duplicate") { await wait(() => ruleNode()?.textContent.includes(adoptedLabel()), "Duplicate click completes once"); assertAdopted(); check(commands("set-adjustment").length === 1, "Rapid duplicate click confirms only once"); }
    else check(commands("set-adjustment").length === 0 && !kept().length, "Account change/unmount before propose response must not confirm");
  } else throw Error("Unknown scenario: " + scenario);
  verify(scenario === "composer" ? 1 : 0);
  return { scenario, realActions: true, ipcHttpEdgesOnly: true, noPolling: true, unexpectedBoundaries: unexpected.length, proposes: commands("propose-adjustment").length, confirmations: commands("set-adjustment").length, modelPrompts: prompts.length, learning };
};
window.styleLearningVisual = async language => { await start(language); proposalButton().scrollIntoView({ block: "center" }); await sleep(); return window.styleLearningLayout("proposal"); };
window.styleLearningVisualAdopt = async () => { await wait(() => !proposalButton()?.disabled, "CDP adoption settles"); assertAdopted(); verify(); ruleNode().scrollIntoView({ block: "center" }); await sleep(); return window.styleLearningLayout("adopted"); };
window.styleLearningTrace = () => ({ calls, prompts, unexpected, learning });
window.styleLearningLayout = stage => {
  const target = stage === "proposal" ? proposalButton() : [...ruleNode().querySelectorAll('button')].find(button => button.textContent === (i18n.language.startsWith("zh") ? "撤销" : "Revoke"));
  const rect = target.getBoundingClientRect(), hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
  const selectors = ['.cf-style-learning', '.cf-style-learning-main', '.cf-style-discussion', '.cf-style-proposal', '.cf-style-rule-form', '.cf-style-adjustment', '.cf-style-stat'];
  return { stage, label: target.textContent, disabled: target.disabled, target: { x: rect.x, y: rect.y, right: rect.right, bottom: rect.bottom, width: rect.width, height: rect.height }, hitTarget: hit === target || target.contains(hit), rootWidth: document.documentElement.scrollWidth,
    overflow: selectors.flatMap(selector => [...document.querySelectorAll(selector)].filter(node => node.scrollWidth > node.clientWidth + 1).map(node => ({ selector, scrollWidth: node.scrollWidth, clientWidth: node.clientWidth }))), adopted: Boolean(ruleNode()?.querySelector('.cf-meta')?.textContent.includes(adoptedLabel())), modelPrompts: prompts.length };
};
