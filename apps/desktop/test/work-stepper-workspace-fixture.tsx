import React from "react";
import { IPC } from "@pi-desktop/shared";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { catalogs } from "@pi-desktop/i18n";
import "../src/features/content-factory/content-factory.css";
import { ProjectPage } from "../src/features/content-factory/ProjectPage";
import { currentFactory, ensureFactoryLoaded, resetFactoryForTests, useFactory, patchProject } from "../src/features/content-factory/store";
import { factoryText } from "../src/features/content-factory/text";
import { useAppStore } from "../src/stores/app-store";
import { api } from "../src/lib/api";
import { Button } from "../src/components/ui";
import { useWorkDiscussion, toggleWorkDiscussion } from "../src/features/content-factory/workDiscussion";
import { setProfileScope } from "../src/features/content-factory/profileScope";
import { baselineProfile } from "../src/features/content-factory/profiles";
import { loadProfiles } from "../src/features/content-factory/profileStore";

window.piDesktop = { platform: "darwin", on: () => () => {}, invoke: async (channel: string) => { if (channel === IPC.invoke.modesRunGet) return { ok: true, data: { run: null } }; throw new Error("Unexpected IPC: " + channel); } } as unknown as typeof window.piDesktop;
// All records and responses in this isolated fixture are demo data.
const sessions: Array<Record<string, unknown>> = [], prompts: string[] = [];
let creates = 0;
const publications: Array<Record<string, unknown>> = [];
Object.assign(api, {
  loadNexcutFactory: async () => null, saveNexcutFactory: async () => {},
  getProject: async () => ({ workspace: null }), prepareNexcutWorkspace: async () => ({ path: "/work" }), setProject: async (path: string) => ({ workspace: { path, name: "Authoring" } }),
  listNexcutStyles: async () => [{ name: "Demo concise", distilled: true }],
  readNexcutStyle: async () => ({ profile: {} }), nexcutStyleLearning: async () => ({ corpus: [], adjustments: [] }),
  configureSession: async (id: string, config: Record<string, unknown>) => { const session = sessions.find(item => item.id === id)!; Object.assign(session, config); return { session: { ...session } }; }, nexcutAccountStatus: async () => ({ loggedIn: true, user: { id: "account" } }),
  createSession: async (input: Record<string, unknown>) => { creates++; const session = { ...input, id: "work-session", source: "desktop", createdAt: "now", updatedAt: "now", messageCount: 0 }; sessions.push(session); return { session }; },
  getSession: async () => ({ session: { ...sessions[0], messages: [] } }),
  listSessions: async () => ({ sessions }), listQueuedPrompts: async () => ({ entries: [] }),
  prompt: async input => { prompts.push(input.content); return { accepted: true }; },
  pendingPlans: async () => ({ plans: [], state: "inactive" }), pendingInteractive: async () => ({ asks: [], permissions: [] }),
  getTodos: async (sessionId: string) => ({ sessionId, todos: [], revision: 0 }), onHostStatus: () => () => {},
  backgroundTasksList: async () => ({ tasks: [] }), onBackgroundTasksChanged: () => () => {},
});
window.fetch = async (input, init) => {
  const url = String(input);
  const path = new URL(url).pathname;
  if (path.endsWith("/calendar/calendar-history")) return new Response(JSON.stringify({ ok: true, data: { item: { id: "calendar-history", profileId: "default", productionRun: { id: "actual-calendar-run", status: "completed", startedAt: "2026-12-01T00:00:00Z", credits: 7, scriptStatus: "completed", videoStatus: "completed" } } } }));
  if (path.endsWith("/publish-records")) {
    if (init?.method === "POST") { const record = { ...JSON.parse(String(init.body)), id: "publication", profileId: "default" }; publications.push(record); return new Response(JSON.stringify({ ok: true, data: { record } })); }
    return new Response(JSON.stringify({ ok: true, data: { items: publications } }));
  }
  if (path.endsWith("/metrics/reminders") || path.endsWith("/metrics/snapshots")) return new Response(JSON.stringify({ ok: true, data: { items: [] } }));
  if (path.endsWith("/reviews/weekly")) return new Response(JSON.stringify({ ok: true, data: { weekStart: "2026-12-01", publishedCount: 0, completedCount: 0, productionSeconds: null, strongestContent: null, cohorts: [], experiment: null } }));
  if (url.includes("/profiles/default/context")) return new Response(JSON.stringify({ ok: true, data: { profileId: "default", profileRevision: 1, boundaries: [], memory: [] } }));
  if (url.endsWith("/profiles")) return new Response(JSON.stringify({ ok: true, data: { profiles: [{ ...baselineProfile("Offline author", "Check real bills"), id: "default", revision: 1, createdAt: "2026-12-01", updatedAt: "2026-12-01" }], defaultProfileId: "default", activeProfileId: "default" } }));
  if (init?.method === "POST" && !url.endsWith("/quote")) throw new Error("Unexpected paid call " + url);
  if (url.endsWith("/api/presets")) return new Response(JSON.stringify([{ id: "serif", title: "Serif", hooks: [], tags: [], effects: [] }]), { status: 200 });
  if (url.includes("/quote")) return new Response(JSON.stringify({ totalCredits: 5, estimateOnly: true, sufficient: true }), { status: 200 });
  if (url.includes("/avatars")) return new Response(JSON.stringify({ ok: true, data: { avatars: [] } }), { status: 200 });
  if (url.includes("/inspirations")) return new Response(JSON.stringify({ ok: true, data: { items: [{ id: "reference", title: "Reference", body: "Real reference facts", sourceType: "link", breakdownStatus: "ready", profileId: "default", breakdown: { oneLiner: "Check the bill", hook: { quote: "Real reference facts", type: "Evidence", why: "Real evidence" }, segments: [{ role: "Evidence", summary: "Account for the bill" }], whyViral: { reusable: [], notReusable: [] }, template: "Evidence then decision", topics: [], sourceQuality: "text", profileId: "default", profileRevision: 1, model: "fixture", createdAt: "2026-12-01" } }] } }), { status: 200 });
  return new Response(JSON.stringify({ ok: true, data: {} }), { status: 200 });
};
await i18n.use(initReactI18next).init({ lng: "en", resources: { en: { translation: catalogs.en }, "zh-CN": { translation: catalogs["zh-CN"] } }, interpolation: { escapeValue: false } });
setProfileScope("account", "default", "default");
await ensureFactoryLoaded(); await loadProfiles(true);
resetFactoryForTests({ version: 1, projects: [{ id: "p", title: "A real topic", topic: "A real topic", scriptId: "s", createdAt: "now" }], scripts: [{ id: "s", title: "Draft", body: "", projectId: "p", updatedAt: "now" }] });
useAppStore.setState({ page: "projects", workspace: null, activeProjectPath: undefined, activeSessionId: "old",
  providers: [{ id: "demo", name: "Demo (offline)", enabled: true, authKind: "none", defaultModelId: "demo-model", supportedThinkingLevels: ["off"], models: [{ id: "demo-model", name: "Demo model", thinkingLevels: ["off"] }, { id: "user-choice", name: "User-selected demo model", thinkingLevels: ["off"] }] }] as never,
  providerModels: {}, settings: { defaultProviderId: "demo", defaultModelId: "demo-model", enterToSend: true } as never, recentModels: [], messages: [], plugins: [],
});
function App() {
  const { state } = useFactory(), discussion = useWorkDiscussion();
  return <div className="fixture-shell main-pane"><div className="main-titlebar fixture-chrome" /><Button className="app-work-panel-toggle no-drag" data-work-discussion-toggle aria-label="Toggle work discussion" aria-pressed={discussion.open} onClick={toggleWorkDiscussion}>◧</Button><div className="route-surface route-page"><div className="nexcut-hub"><ProjectPage project={state.projects[0]} script={state.scripts[0]} tx={factoryText(i18n.language)} onBack={() => {}} /></div></div></div>;
}
const root = createRoot(document.getElementById("root")!);
flushSync(() => root.render(<App />));
const wait = (ms = 100) => new Promise(resolve => setTimeout(resolve, ms));
const check = (value: unknown, message: string) => { if (!value) throw new Error(message); };
const click = async (selector: string) => { const node = document.querySelector<HTMLButtonElement>(selector); check(node, "Missing " + selector); node!.click(); await wait(); };
const input = async (selector: string, value: string) => {
  const node = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)!;
  check(node, "Missing input " + selector);
  const proto = node instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(node, value);
  node.dispatchEvent(new Event("input", { bubbles: true })); await wait();
};
const block = (tag: string, value: unknown) => "```" + tag + "\n" + JSON.stringify(value) + "\n```";
(window as unknown as { probe: () => Promise<unknown> }).probe = async () => {
  await wait(300);
  check(creates === 1 && prompts.length === 0 && document.querySelector(".cf-project-agent-panel .composer-input"), "Entry opens one real discussion without sending");
  check(!document.querySelector('[data-action="open-work-discussion"]'), "No duplicate discussion button");
  const quick = document.querySelector('.cf-work-discussion-quick')!, pane = document.querySelector('.session-pane')!, composer = document.querySelector('.composer-dock')!;
  check(!document.querySelector('.cf-work-discussion > header, .cf-work-discussion [data-action="project-quick-write"]'), "No discussion title or duplicate Write action");
  check(quick.previousElementSibling === pane && quick.nextElementSibling === composer && quick.querySelectorAll('button svg').length === 2, "Stage-specific icon quick actions are directly above input");
  check(document.querySelectorAll("[data-work-stage]").length === 4 && !document.querySelector('[data-work-stage="cover"],[data-work-stage="publish"]'), "Four navigable stages; cover/publication hidden");
  await click('[data-work-stage="topic"]');
  check(!document.querySelector('.cf-work-discussion-quick'), "Topic no longer exposes Change angle shortcut");
  check(!document.querySelector('[data-topic-more]') && document.querySelectorAll('[data-work-topic] [data-topic-field]').length === 1, "Only sentence input remains");
  check(!document.querySelector('.work-input-panel > h3,.work-output-panel > h3,.work-relay-summary'), "No redundant Input/Output or relay summary");
  await input('[data-topic-sentence]', "What should we check on the bill?");
  const generate=document.querySelector<HTMLButtonElement>('[data-action="generate-work-topics"]')!;generate.click();generate.click();await wait(300);
  check(prompts.length === 1 && prompts[0].includes("Generate 2–3 distinct") && !document.querySelector('.session-pane')?.textContent?.includes("nexcut-topics"), "Generate topic has its own clean visible request");
  check(document.querySelector('[data-action="generate-work-topics"]')?.hasAttribute('disabled'), "Generating blocks duplicate request");
  const options=[{title:"What should we check on the bill?",angle:"Show the actual cost",audience:"Renters",anchor:"",summary:"Compare verified costs"},{title:"Which recurring fee can we avoid?",angle:"Compare alternatives",audience:"Renters",anchor:"",summary:"One practical decision"},{title:"What does the monthly total hide?",angle:"Explain the annual cost",audience:"New renters",anchor:"",summary:"Use the dated bill"}];
  useAppStore.setState({ runningSessions: {}, messages: [...useAppStore.getState().messages, { id: "topic-result", role: "assistant", status: "complete", createdAt: "now", content: "Your topic choices are ready on the left.\n\n" + block("nexcut-topics", { candidates:options }) }] as never });
  await wait();
  check(document.querySelectorAll('[data-topic-candidate]').length === 3 && currentFactory().projects[0].topicBrief?.angle !== "Show the actual cost", "All candidates shown on left; none adopted automatically");
  check(!document.querySelector('[data-action="work-next"]'), "Choose a candidate instead of bypassing the choice");
  check(!document.querySelector('.session-pane')?.textContent?.includes('"candidates"'), "Raw topic JSON hidden from conversation: " + document.querySelector('.session-pane')?.textContent);
  const selected=document.querySelector<HTMLButtonElement>('[data-topic-candidate="0"] [data-action="select-work-topic"]')!;selected.click();selected.click();await wait();
  check(currentFactory().projects[0].topicBrief?.angle === "Show the actual cost" && document.querySelector('[data-active-work-stage="script"]'), "Explicit choice adopts once and enters script");
  check(!currentFactory().projects[0].writeRequest && !currentFactory().projects[0].startWriting && prompts.length===1, "Choosing never starts writing");
  check(document.querySelector<HTMLTextAreaElement>("[data-script-requirement]")!.value === "", "Requirements default empty, not topic");
  check(document.querySelector('.work-input-panel [data-writing-settings]') && document.querySelector('.work-output-panel .work-script-sheet'), "Writing form and editable output are separate plates");
  await click('.work-settings-content button[aria-label="Writing style"]');
  await click('[data-menu-value="Demo concise"]');
  await click('.work-settings-content button[aria-label="Target length"]');
  await click('[data-menu-value="120"]');
  check(currentFactory().scripts[0].styleName === "Demo concise" && currentFactory().projects[0].durationSeconds === 120, "Real style and duration controls persist");
  await click('.work-settings-content button[aria-label="Target length"]');
  await click('[data-menu-value="60"]');
  await input('[data-script-requirement]', "Keep it concrete");
  check(document.querySelector<HTMLTextAreaElement>('[data-script-requirement]')!.value === "Keep it concrete", "Requirements persist in form");
  const write = document.querySelector<HTMLButtonElement>('[data-action="work-write-script"]')!;
  write.click(); write.click(); await wait(300);
  check(prompts.length === 2 && creates === 1, "Double click starts one local agent write");
  check(document.querySelector<HTMLButtonElement>('[data-action="work-write-script"]')!.disabled && document.querySelector<HTMLButtonElement>('[data-action="project-quick-review"]')!.disabled, "Loading disables write and polish without blocking navigation");
  await click('.composer-model-thinking-chip');
  await click('.composer-model-option[title="user-choice"]');
  check(useAppStore.getState().sessions.find(item => item.id === "work-session")?.modelId === "user-choice", "Model choice is user-owned");
  const request = currentFactory().projects[0].writeRequest!;
  check(prompts[1].includes(request.id) && prompts[1].includes("Keep it concrete") && prompts[1].includes("Show the actual cost"), "Shared agent receives separate topic and requirements");
  useAppStore.setState({ runningSessions: { "work-session": true }, messages: [...useAppStore.getState().messages, { id: "progress", role: "assistant", status: "streaming", createdAt: "now", content: block("nexcut-progress", { requestId: request.id, step: 1, status: "waiting", summary: "Recommended angle, continuing", question: "Which personal example?" }) }] as never });
  await wait();
  check(currentFactory().projects[0].writeRequest?.question === "Which personal example?", "Nonblocking question visible");
  check(document.querySelector('[data-work-stage="topic"]')?.textContent?.includes("Your input"), "Stepper shows waiting");
  const work = document.querySelector(".work-main")!.getBoundingClientRect(), dock = document.querySelector(".cf-project-agent-panel")!.getBoundingClientRect();
  check(work.right <= dock.left + 1 && dock.right <= innerWidth + 1, "Dock does not overlay workspace");
  const resize = document.querySelector<HTMLElement>('[role="separator"]')!;
  const widthBefore = Number(resize.getAttribute("aria-valuenow"));
  resize.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true })); await wait();
  check(Number(resize.getAttribute("aria-valuenow")) > widthBefore, "Keyboard resizing works");
  await click('[data-work-discussion-toggle]');
  const phrase = "你先核对账单再决定。", body = phrase.repeat(Math.round(292 / Array.from(phrase).length));
  patchProject("p", { reference: { inspirationId: "reference", mode: "structure" } }); await wait();
  const answer = { id: "answer", role: "assistant", status: "complete", createdAt: "now", content: block("nexcut-script", { requestId: request.id, title: "Real draft", script: body, angle: "Show the actual cost", summary: "Concrete comparison", segmentMappings: [{ paragraphIndex: 0, referenceSegmentIndex: 0, reason: "Actual bill comparison" }] }) + "\n" + block("nexcut-publish", { platforms: [{ platform: "抖音", titles: ["核对账单"], covers: ["先算账"], openings: [phrase] }] }) };
  useAppStore.setState({ messages: [...useAppStore.getState().messages.filter(item => item.id !== "progress"), answer] as never, runningSessions: {} }); await wait(300);
  check(currentFactory().scripts[0].body === body && currentFactory().scripts[0].versions?.length === 1, "Button result automatically adopted while collapsed");
  check(currentFactory().projects[0].writeDetails?.correspondence?.segmentMappings[0]?.reason === "Actual bill comparison", "Real returned mapping is persisted at adoption");
  check(document.querySelector("[data-reference-correspondence]")?.textContent?.includes("Actual bill comparison"), "Persisted exact mapping renders in Work");
  check(!currentFactory().projects[0].writeRequest && currentFactory().projects[0].steps?.find(step => step.stage === "script")?.status === "done", "Completed run summary persists");
  await click('[data-work-discussion-toggle]');
  check(useAppStore.getState().sessions.find(item => item.id === "work-session")?.modelId === "user-choice", "Collapse/reopen preserves user model");
  check(!document.querySelector('[data-action="save-publish-copy"]'), "P4.5 automatically adopted publishing block has no duplicate save action");
  const suggestion = { ...answer, id: "suggestion", content: block("nexcut-script", { title: "Optional", script: "Only a suggestion" }) };
  useAppStore.setState({ messages: [answer, suggestion] as never }); await wait();
  check(currentFactory().scripts[0].body === body, "Chat suggestion never auto-applies");
  const add = [...document.querySelectorAll<HTMLButtonElement>("button")].find(node => node.textContent === "Add revision to options")!;
  check(add, "Suggestion has explicit Add action"); add.click(); await wait();
  check(currentFactory().scripts[0].body === body && currentFactory().scripts[0].versions?.length === 2, "Adopt candidate preserves selected body");
  await click('[data-work-stage="presenter"]');
  check(!document.querySelector('.cf-work-discussion-quick'), "Presenter has no unrelated writing shortcuts");
  const own = [...document.querySelectorAll<HTMLButtonElement>("button")].find(node => node.textContent === "Record myself")!; own.click(); await wait();
  check(document.querySelector('input[type="file"]'), "Own recorded video intake is reachable");
  await click('[data-work-stage="edit"]');
  check(!document.querySelector('.cf-work-discussion-quick'), "Edit has no unrelated writing shortcuts");
  const skipEdit = [...document.querySelectorAll<HTMLButtonElement>("button")].find(node => node.textContent === "Skip editing")!; skipEdit.click(); await wait();
  check(currentFactory().projects[0].editSkipped === true && currentFactory().projects[0].autoEdit === false, "Skip editing disarms auto edit");
  check(document.querySelector('[data-active-work-stage="edit"]') && !document.querySelector('[data-action="work-next"]'), "Editing is final; no hidden next step");
  check(!document.querySelector('.work-cover-step,.work-publish-step,.cf-publish-record-form'), "Cover and publication forms are not mounted");
  const legacyRecords=[{id:"kept-publication",platform:"抖音",url:"https://example.com/my-post",publishedAt:"now"}];
  patchProject("p",{coverSetup:{frame:2,size:"3x4",words:"Existing cover"},publishRecords:legacyRecords});await wait();
  check(currentFactory().projects[0].coverSetup?.words === "Existing cover" && currentFactory().projects[0].publishRecords?.[0]?.id === "kept-publication", "Hidden legacy evidence retained");
  check(prompts.length === 2, "Navigation, questions, suggestions and skips send no extra model calls");
  resetFactoryForTests({ version: 1, projects: [{ id: "auto", title: "Deliberate entry", topic: "Explain the bill", scriptId: "auto-script", createdAt: "now", startWriting: true }], scripts: [{ id: "auto-script", title: "Draft", body: "", updatedAt: "now", projectId: "auto" }] });
  await wait(400);
  check(prompts.length === 3 && currentFactory().projects[0].writingStartedAt && !currentFactory().projects[0].startWriting, "Do-this marker automatically starts once");
  patchProject("auto", { title: "Reopened work" }); await wait(200);
  check(prompts.length === 3, "Rerender/reopen of consumed marker cannot send twice");
  patchProject("auto", { profileId: "default", accountId: "account", calendarEntryId: "calendar-history", calendarAccountId: "account" }); await wait(150);
  check(document.querySelector('[data-calendar-run="actual-calendar-run"]')?.textContent?.includes("7"), "P4.6 calendar Work discussion shows its actual historical run");
  return { fourSteps: true, oneWrite: true, nonblockingQuestion: true, nonOverlayDock: true, resize: true, collapsedAdoption: true, suggestionConsent: true, ownRecording: true, skips: true, hiddenPublicationRetained: true };
};

(window as unknown as { scene: (language: string, empty: boolean, open: boolean) => Promise<void> }).scene = async (language, empty, open) => {
  await i18n.changeLanguage(language);
  document.documentElement.lang = language;
  const id = currentFactory().projects[0].id;
  patchProject(id, { activeStage: "script", writeRequest: undefined, startWriting: false });
  document.querySelector<HTMLButtonElement>('[data-work-stage="script"]')!.click();
  await wait();
  const draft = currentFactory().scripts[0];
  const demoBody = language.startsWith("zh") ? "先核对账单，再决定是否购买。\n\n把真实的费用摆出来，比较每一项开支，再给出你的判断。" : "Check the actual bill before you decide.\n\nStart with the numbers you know. Compare the monthly cost, the cost of the alternative, and what you would actually use.\n\nThen give your audience one clear next step: check their own bill before committing.";
  resetFactoryForTests({ ...currentFactory(), scripts: [{ ...draft, body: empty ? "" : demoBody, ...(!empty ? { versions: [{ title: "Demo selected script", script: demoBody }] } : {}) }] });
  const toggle = document.querySelector<HTMLButtonElement>('[data-work-discussion-toggle]')!;
  if ((toggle.getAttribute("aria-pressed") === "true") !== open) toggle.click();
  await wait(200);
  document.querySelector(".work-workspace-body")!.scrollTop = 0;
  document.querySelector(".work-stage-scroll")!.scrollTop = 0;
};


Object.assign(window, { topicScene: async (language: string) => {
  await i18n.changeLanguage(language); document.documentElement.lang = language;
  document.querySelector<HTMLButtonElement>('[data-work-stage="topic"]')!.click();
  const toggle = document.querySelector<HTMLButtonElement>('[data-work-discussion-toggle]')!;
  if (toggle.getAttribute("aria-pressed") !== "true") toggle.click();
  await wait(200);
  document.querySelector(".work-workspace-body")!.scrollTop = 0;
  document.querySelector(".work-stage-scroll")!.scrollTop = 0;
  const fields = [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[data-work-topic] input,[data-work-topic] textarea')].filter(n => n.checkVisibility());
  const next = document.querySelector<HTMLButtonElement>('[data-action="work-next"]')!;
  const header = document.querySelector('.work-header')!.getBoundingClientRect();
  check(fields.length === 7 && fields.some(field => field.matches('[data-topic-sentence][data-topic-field="title"]')), "Structured brief is visible while a sentence alone remains sufficient");
  check(!next.disabled && !document.querySelector('[data-topic-more]') && document.querySelector('.cf-project-agent-panel'), "Sentence alone continues with discussion open");
  check(header.top >= 0 && header.height <= 47 && document.documentElement.scrollWidth <= innerWidth, "Compact topic layout fits");
  return { visibleFields: fields.length, continuationEnabled: !next.disabled, defaultDiscussionOpen: true, headerHeight: header.height };
} });

Object.assign(window,{topicCandidatesScene:async(language:string)=>{
  await i18n.changeLanguage(language);document.documentElement.lang=language;
  document.querySelector<HTMLButtonElement>('[data-work-stage="topic"]')!.click();await wait();
  const {workTopic}=await import("../src/features/content-factory/WorkModel");
  const {saveWorkTopicCandidates}=await import("../src/features/content-factory/workTopicEditing");
  const p=currentFactory().projects[0];
  const options=language.startsWith("zh")?[{title:"AI接手的是剪辑里的哪一半？",angle:"把照做和需要判断的工作拆开，给出可操作的判断标准。",audience:"内容创作者",anchor:"",summary:"从已有实践出发，不编造外部数据。"},{title:"一条视频的剪辑成本花在哪里？",angle:"比较重复劳动和创作判断，把成本讲清楚。",audience:"自媒体人和小团队",anchor:"",summary:"给观众一个能用在自己工作流里的选择标准。"},{title:"工具都一样，视频为什么还不一样？",angle:"从节奏和信息选择讨论创作者的价值。",audience:"视频剪辑入门者",anchor:"",summary:"聚焦真实可说明的差别，不做夸张承诺。"}]:[1,2,3].map(n=>({title:"Practical topic "+n,angle:"A concrete decision grounded in the supplied idea.",audience:"Creators",anchor:"",summary:"Explain a useful distinction without invented evidence."}));
  saveWorkTopicCandidates(p.id,options,JSON.stringify(workTopic(p)));await wait();
  return {width:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth,candidates:document.querySelectorAll('[data-topic-candidate]').length,headers:document.querySelectorAll('.work-input-panel > h3,.work-output-panel > h3,.work-relay-summary').length,prompts:prompts.length};
}});
