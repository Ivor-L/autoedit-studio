import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import test from "node:test";
const root = fileURLToPath(new URL("../../..", import.meta.url));
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");

test("iteration: real profile onboarding, scoped clients, board, breakdown and stale-owner paths in isolated Chromium", { timeout: 90000 }, async () => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "iteration-ui-"));
  await mkdir(join(temp, "home"));
  const fixture = `
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { api } from "./src/lib/api";
import { ProfileGenerationPanel } from "./src/features/content-factory/ProfileGenerationPanel";
import { useAppStore } from "./src/stores/app-store";
import { ProfilesPage } from "./src/features/content-factory/ProfilesPage";
import { AutoeditNav } from "./src/features/autoedit/AutoeditNav";
import { ContentFactoryPage } from "./src/features/content-factory/ContentFactoryPage";
import { BreakdownInspector } from "./src/features/content-factory/BreakdownInspector";
import { IdeaComposer } from "./src/features/content-factory/InspirationPage";
import { TopicBoard } from "./src/features/content-factory/TopicBoard";
import { baselineProfile, profiles as profileClient, profileEnhancement } from "./src/features/content-factory/profiles";
import { loadProfiles, saveProfile, switchProfile, resetProfilesForTests, applyProfileMemory, useProfiles, observeProfileGeneration } from "./src/features/content-factory/profileStore";
import { profileScope, setProfileScope } from "./src/features/content-factory/profileScope";
import { cloudRequest, cloud } from "./src/features/content-factory/cloud";
import { topicFromBreakdown, usableBreakdown, breakdownClient } from "./src/features/content-factory/breakdown";
import { buildTopicBoard } from "./src/features/content-factory/topicBoardModel";
import { classifyIterationInput } from "./src/features/content-factory/iterationInput";
import { ensureFactoryLoaded, currentFactory } from "./src/features/content-factory/store";
import { projectForBreakdown, openTopicProject, takeTopicStart, setTopicProjectState } from "./src/features/content-factory/flows";
import { iterationText } from "./src/features/content-factory/iterationText";
import { factoryText } from "./src/features/content-factory/text";
import "./src/features/content-factory/iteration.css";
import "./src/features/content-factory/content-factory.css";
import "./src/features/autoedit/autoedit.css";
import "./src/styles/tokens.css";
import "./src/styles/ui-kit.css";
const check = (value, message) => { if (!value) throw new Error(message); };
let account = "owner", pausedPatch, releasePatch;
const requests = [], changes = [];
const make = (id, name = id) => ({ ...baselineProfile(name, "Teach practical science"), id, revision: 1, createdAt: "2026-12-01", updatedAt: "2026-12-01" });
let profiles = [make("default")];
const savedIdeas = new Map(); let enhanceReads = 0, interruptEnhance = false, enhanceMode = "plain", retryInterrupt = true;
let styleCreates = 0, localPrompts = 0; const homepage = "https://www.douyin.com/user/MS4wLjABAAAAfixture";
const breakdown = { oneLiner: "A useful evidence-backed pattern", hook: { quote: "What changed?", type: "question", why: "Concrete contrast" }, segments: [{ start: 2, end: 8, role: "Proof", summary: "Demonstration" }], whyViral: { reusable: ["Proof before claims"], notReusable: ["Unknown paid distribution"] }, commentNeeds: ["How does it work?"], template: "Problem → proof → lesson", topics: [{ title: "Our original topic", angle: "Explain the evidence", why: "Matches audience" }, { title: "Second original topic", angle: "Test a common belief", why: "Specific angle" }, { title: "Third original topic", angle: "Show a useful case", why: "Evidence" }], sourceQuality: "transcript", profileId: "default", profileRevision: 1, model: "fixture", createdAt: "2026-12-01" };
let source = { id: "source", title: "SOMEONE ELSE'S ORIGINAL TITLE", body: "Real source text", transcript: "Real transcript evidence", sourceType: "link", profileId: "default", breakdownStatus: "ready", breakdown, actualCredits: 7 };
const legacy = { id: "legacy", title: "Legacy work", createdAt: "2026-11-30" };
const doc = { version: 1, scripts: [], projects: [legacy, { id: "foreign", title: "Foreign profile", profileId: "other", accountId: "owner", createdAt: "2026-12-01" }] };
Object.assign(api, { nexcutAccountStatus: async () => ({ loggedIn: true, billing: true, user: { id: account, name: account }, rechargeUrl: "https://billing.example.invalid/topup" }), listNexcutStyles: async () => [], loadNexcutFactory: async () => doc, saveNexcutFactory: async value => { changes.push(value); }, });
window.fetch = async (url, init = {}) => {
  const u = new URL(String(url)); const path = u.pathname.replace("/api/cloud/content", "");
  const body = init.body ? JSON.parse(init.body) : null;
  requests.push({ path, query: u.search, method: init.method || "GET", body });
  let data;
  const strict = (value, keys) => check(value && Object.keys(value).every(k => keys.includes(k)), "Backend extra=forbid: " + JSON.stringify(value));
  const wire = value => { strict(value, ["name", "direction", "platforms", "stage", "homepageLinks", "positioning", "boundaries", "styleId", "sources", "automation", "defaults", "audiencePains", "audienceInterests", "compliance", "style", "platformNotes"]); check(!("memory" in value), "Generic profile input must omit memory"); };
  if (path === "/profiles" && init.method === "POST") { wire(body); const p = { ...body, memory: [], id: "profile-" + profiles.length, revision: 1, createdAt: "2026-12-01", updatedAt: "2026-12-01" }; profiles.push(p); data = { profile: p }; }
  else if (path === "/profiles") data = { profiles, defaultProfileId: "default", activeProfileId: "default", maxProfiles: 5 };
  else if (path.startsWith("/profiles/") && init.method === "PATCH") { strict(body, ["expectedRevision", "input"]); wire(body.input); check(body.expectedRevision >= 1, "Expected revision"); if (pausedPatch) await new Promise(resolve => { releasePatch = resolve; }); const previous = profiles.find(p => p.id === path.split("/")[2]); check(previous.revision === body.expectedRevision, "Server revision fence"); const p = { ...previous, ...body.input, memory: previous.memory, revision: previous.revision + 1 }; profiles = profiles.map(x => x.id === p.id ? p : x); data = { profile: p }; }
  else if (path.startsWith("/profiles/") && path.endsWith("/memory/actions")) { strict(body, ["id", "kind", "text", "stage", "refId", "confirmed"]); check(body.confirmed === true && body.refId === "user", "Explicit memory confirmation"); const p = profiles.find(p => p.id === path.split("/")[2]); const memory = { id: body.id, kind: body.kind, text: body.text, stage: body.stage, confirmedByUser: true, evidence: [{ type: "user", refId: "user", at: "2026-12-01" }] }; p.memory = [...p.memory.filter(m => m.id !== memory.id), memory]; p.revision++; data = { memory }; }
  else if (path === "/avatars" || path === "/topics/library") data = { items: [], nextCursor: null };
  else if (path === "/api/presets") data = [];
  else if (path === "/calendar") data = { items: [], workerAvailable: true };
  else if (path === "/inspirations/text") {
    strict(body, ["text", "title", "topicBrief", "origin", "reference"]);
    if (body.topicBrief) {
      strict(body.topicBrief, ["title", "angle", "audience", "goal", "platform", "format", "reason", "outline", "missingEvidence", "sources", "origin", "series", "expiresAt", "sensitive"]);
      check(body.origin.id === "source" && body.origin.topicIndex === body.reference.pickedTopicIndex && body.topicBrief.origin.id === body.origin.id, "Wire source ID and topic index, not local composite origin");
      check(!("version" in body.topicBrief) && !("recommendationId" in body.topicBrief), "IdeaBrief forbids recommendation snapshot metadata");
    }
    const identity = body.origin ? JSON.stringify(body.origin) : body.text;
    if (!savedIdeas.has(identity)) savedIdeas.set(identity, { id: "idea-" + requests.length, title: body.title || body.text, body: body.text, sourceType: "text", profileId: u.searchParams.get("profileId"), ...(body.topicBrief ? { topicBrief: body.topicBrief, origin: body.origin, reference: body.reference } : {}) });
    data = { inspiration: savedIdeas.get(identity), created: true };
  }
  else if (path === "/inspirations") data = { items: [...savedIdeas.values()], nextCursor: null };
  else if (path === "/inspirations/link") { strict(body, ["url"]); data = window.linkCredits ? { jobId: null, status: "failed", inspirationIds: ["credit-link"], inspiration: { id: "credit-link", title: "Retained link", body: "", sourceType: "link", profileId: "default", breakdownStatus: "credits", sourceUrl: body.url }, error: "积分不足" } : { jobId: "link-job", status: "queued", inspirationIds: [source.id], inspiration: source, error: null }; }
  else if (path === "/inspirations/credit-link/breakdown") {
    check(body === null, "Retry uses server-owned admission identity");
    if (window.linkRetryMode === "credits") return new Response(JSON.stringify({ ok: false, error: { code: "INSUFFICIENT_CREDITS", message: "Insufficient credits" } }), { status: 402 });
    if (window.linkRetryMode === "timeout") throw new DOMException("Timeout", "TimeoutError");
    if (window.linkRetryMode === "malformed") return new Response(JSON.stringify({ ok: true, data: { status: "queued" } }), { status: 200 });
    data = { jobId: "credit-retry-job", status: "queued", inspirationIds: ["credit-link"], inspiration: { id: "credit-link", title: "Retained link", body: "", sourceType: "link", profileId: "default", breakdownStatus: "fetching" }, error: null };
  }
  else if (path === "/inspirations/source/breakdown") { check(body === null, "Breakdown admission has no body"); data = { jobId: "breakdown-job", status: "queued", inspirationIds: [source.id], inspiration: { ...source, breakdownStatus: "analyzing" }, error: null }; }
  else if (path === "/inspirations/source/content") { strict(body, ["text"]); data = { jobId: "continued-job", status: "queued", inspirationIds: [source.id], inspiration: { ...source, body: body.text, breakdownStatus: "analyzing" }, error: null }; }
  else if (path === "/inspirations/source/breakdown/visual/quote") { check(body === null, "Visual quote has no body"); data = { totalCredits: 2, balance: 100 }; }
  else if (path === "/inspirations/source/breakdown/topics" || path === "/inspirations/source/breakdown/visual") { strict(body, ["operationId"]); check(/^[A-Za-z0-9_-]{16,80}$/.test(body.operationId), "Operation regex");
    const responseMode = path.endsWith("/visual") ? window.visualStatus : window.topicsStatus;
    if (responseMode === "credits") return new Response(JSON.stringify({ ok: false, error: { code: "INSUFFICIENT_CREDITS", message: "Insufficient credits" } }), { status: 402 });
    if (responseMode === "timeout") throw new DOMException("Timed out after admission", "TimeoutError");
    if (responseMode === "malformed") return new Response(JSON.stringify({ ok: true, data: { status: "failed", credits: "bad", result: null } }), { status: 200 });
    if (path.endsWith("/visual") && responseMode) return new Response(JSON.stringify({ ok: true, data: { jobId: "visual-job", status: responseMode, credits: 0, result: {}, error: "Confirmed failure refunded" } }), { status: 200 });
    if (path.endsWith("/visual")) { data = { jobId: "visual-job", status: "completed", credits: 2, result: { cuts: 3, avgShotSec: 2, subtitleStyle: "Observed white captions", notes: ["Actual sampled frames"] }, error: null, inspiration: { ...source, breakdown: { ...source.breakdown, visual: { cuts: 3, avgShotSec: 2, subtitleStyle: "Observed white captions", notes: ["Actual sampled frames"] } } } }; return new Response(JSON.stringify({ ok: true, data }), { status: 200 }); }
    data = { jobId: "topics-job", status: window.topicsStatus || "completed", credits: 2, result: { topics: breakdown.topics }, error: window.topicsStatus ? "Awaiting reconciliation" : null, ...(window.topicsStatus ? {} : { inspiration: source }) };
  }
  else if (path === "/inspirations/source") data = { inspiration: source };
  else if (path.endsWith("/generate")) {
    strict(body, ["idempotencyKey"]); check(/^[A-Za-z0-9_-]{16,80}$/.test(body.idempotencyKey), "Durable generation retry identity");
    if (interruptEnhance) { interruptEnhance = false; throw new TypeError("Interrupted acceptance"); }
    const id = path.split("/")[2], jobId = id === "default" ? "enhance-job" : "generate-" + id;
    profiles = profiles.map(p => p.id === id ? { ...p, generation: { status: "queued", jobId } } : p);
    data = { jobId, profileId: id, status: "queued", quoteId: "internal", credits: 3, result: { stages: { plan: { status: "completed", credits: 3 } }, corpus: [] }, error: null };
  }
  else if (path.endsWith("/retry")) { strict(body, ["operationId"]); check(/^[A-Za-z0-9_-]{16,80}$/.test(body.operationId), "Retry operation format"); if (retryInterrupt) { retryInterrupt = false; throw Error("Lost retry acceptance"); } enhanceMode = "corpus"; data = { jobId: "enhance-job", profileId: path.split("/")[2], status: "queued", quoteId: "internal", credits: 3, result: { stages: { plan: { status: "completed", credits: 3 } }, corpus: [] }, error: null }; }
  else if (path.includes("/enhance/jobs/")) {
    enhanceReads++; const id = path.split("/")[2], status = enhanceMode === "failed" || enhanceMode === "unknown" ? "failed" : "completed";
    profiles = profiles.map(p => p.id === id ? { ...p, generation: { status, jobId: "enhance-job" } } : p);
    data = { jobId: "enhance-job", profileId: id, status, quoteId: "internal", credits: 3, result: {
      profile: profiles.find(p => p.id === id), stages: { plan: { status: "completed", credits: 3 }, suggest: { status: enhanceMode === "unknown" ? "uncertain" : enhanceMode === "failed" ? "failed" : "completed", credits: 0 } },
      corpus: enhanceMode === "corpus" ? [{ id: "owned_home_1", profileId: "default", text: "Owned original speech with evidence. ".repeat(8), textKind: "transcript", homeUrl: homepage, sourceUrl: "https://www.douyin.com/video/123", provenance: "own_homepage_verified_creator" }] : [],
      styleExtraction: { execution: "desktop_agent", requiresLocalDistillation: enhanceMode === "corpus", corpusIds: enhanceMode === "corpus" ? ["owned_home_1"] : [] },
    }, error: null };
  }
  else if (path === "/probe") { await new Promise(resolve => { window.resolveProbe = resolve; }); data = { old: true }; }
  else throw new Error("Unexpected real network edge: " + String(url));
  return new Response(JSON.stringify({ ok: true, data }), { status: 200, headers: { "content-type": "application/json" } });
};
function GenerationPanel() { const state = useProfiles(); return <ProfileGenerationPanel profile={state.profiles.find(p => p.id === "default")} />; }
const i18n = createInstance(); await i18n.init({ lng: "en", resources: {} });
let root = createRoot(document.getElementById("root"));
const render = async element => { root.render(<I18nextProvider i18n={i18n}>{element}</I18nextProvider>); await wait(() => true, 40); };
const wait = async (predicate, duration = 2500) => { const until = Date.now() + duration; do { if (predicate()) { await new Promise(r => setTimeout(r, 15)); return; } await new Promise(r => setTimeout(r, 10)); } while (Date.now() < until); throw new Error("Timed out: " + predicate); };
const click = async selector => { const node = document.querySelector(selector); check(node, "Missing " + selector); node.click(); await new Promise(r => setTimeout(r, 30)); };
const input = async (label, value) => { const node = document.querySelector('[aria-label="' + label + '"]'); check(node, "Missing input " + label); const setter = Object.getOwnPropertyDescriptor(node.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, "value").set; setter.call(node, value); node.dispatchEvent(new Event("input", { bubbles: true })); node.dispatchEvent(new Event("change", { bubbles: true })); await new Promise(r => setTimeout(r, 20)); };
window.iterationProbe = async () => {
  const scenarios = [], safetyFailures = [];
  await loadProfiles(); check(profileScope().profileId === "default", "Default selected");
  await render(<ProfilesPage />); await wait(() => document.querySelector('[data-profile-card=default]'));
  await click('[data-action="new-profile"]');
  await input("Profile name", "Science creator");
  await click('.cf-profile-platform-chips button');
  await click('[role="radiogroup"] button:last-child');
  await click('[data-action="profile-next"]');
  await input("Douyin · homepage", homepage);
  await click('[data-action="profile-next"]');
  await input("Direction in one sentence", "Explain useful science");
  await click('[data-action="profile-next"]');
  await click('[data-action="save-profile"]');
  await wait(() => profileScope().profileId === "profile-1" && !document.querySelector('[data-profile-editor]'));
  check(requests.filter(r => r.path === "/profiles/profile-1/generate").length === 1 && !requests.some(r => /quote|breakdown/.test(r.path) || r.path.endsWith("/enhance")), "Wizard directly admits server generation once without quote or Agent");
  check(profiles[1].homepageLinks["抖音"] === homepage, "Selected platform homepage saved");
  scenarios.push("four-step-direct-server-generation-onboarding");
  check(!buildTopicBoard({ projects: doc.projects, scripts: [], sources: [] }).length, "Additional profiles never inherit legacy data");
  const editsBefore = requests.filter(r => r.method === "PATCH").length;
  await render(<ProfilesPage />); await click('[data-profile-card=default] [data-action="manage-profile"]');
  check(profileScope().profileId === "profile-1", "Inspecting a different profile does not switch creation scope");
  await click('[data-action="profile-detail-close"]');
  check(requests.filter(r => r.method === "PATCH").length === editsBefore, "Cancel inspection does not save");
  await click('[data-profile-card=default] [data-action="switch-profile"]');
  check(profileScope().profileId === "default", "Explicit card switch changes the active profile");
  check(document.querySelector('[data-profile-card=default] [data-action="switch-profile"]').disabled, "Current profile switch is disabled");
  await click('[data-profile-card=profile-1] [data-action="manage-profile"]');
  await click('[data-action="edit-profile"]');
  await input("Profile name", "Science profile edited");
  await click('[data-action="profile-next"]'); await click('[data-action="profile-skip"]'); await click('[data-action="profile-next"]');
  await click('[data-action="save-profile"]');
  await wait(() => !document.querySelector('[data-profile-step]'));
  check(profileScope().profileId === "default" && profiles[1].name === "Science profile edited", "Saving a non-current profile never switches active scope");
  check(buildTopicBoard({ projects: doc.projects, scripts: [], sources: [] }).length === 1, "Legacy only on default");
  await cloudRequest("/calendar?from=2026-12-01");
  check(requests.some(r => r.path === "/calendar" && r.query.includes("profileId=default") && r.query.includes("from=")), "Explicit query context: " + JSON.stringify(requests.slice(-4)));
  const stale = cloudRequest("/probe").then(() => false, error => error.name === "AbortError");
  await wait(() => window.resolveProbe); switchProfile("profile-1"); window.resolveProbe(); check(await stale, "Stale read rejected");
  scenarios.push("profile-query-and-stale-read-isolation");
  switchProfile("default"); await ensureFactoryLoaded();
  const before = currentFactory().projects.length;
  await render(<BreakdownInspector item={source} onSeek={seconds => { window.seek = seconds; }} onSaved={item => { window.saved = item; }} />);
  check(document.body.textContent.includes("Evidence: transcript"), "Source quality explicit");
  check(document.body.textContent.includes("Unknown paid distribution"), "Non-reusable factors displayed");
  await click('[data-seek="2"]'); check(window.seek === 2, "Segment seek");
  await click('[data-action="save-breakdown-topic"]'); await wait(() => window.saved);
  check(currentFactory().projects.length === before && window.saved.origin.id === "source:0", "Save retains hydrated origin without creating project");
  const reread = await cloud.listInspirations(); check(reread[0].topicBrief.recommendationId === "breakdown:source:0" && reread[0].reference.pickedTopicIndex === 0, "Server retained structured fields survive a fresh read");
  const changed = await applyProfileMemory("default", { id: "memory-1", kind: "topic", text: "Use real evidence", stage: "kept", refId: "user", confirmed: true });
  check(changed.memory.confirmedByUser && changed.profile.revision === 2, "Confirmed memory separate action advances revision");
  await saveProfile({ ...baselineProfile("Updated", "Direction"), memory: [] }, changed.profile);
  check(profiles[0].memory.length === 1, "Generic profile PATCH preserves memory");
  // Memory remains an explicit service regression, not an editor action.
  const confirmed = await applyProfileMemory("default", { id: "memory-1", kind: "topic", text: "Always show real evidence", stage: "kept", refId: "user", confirmed: true });
  await saveProfile({ ...baselineProfile("Updated", "Direction"), memory: [] }, confirmed.profile);
  check(profiles[0].memory[0].confirmedByUser && profiles[0].memory[0].text === "Always show real evidence", "Explicit memory action and generic PATCH preserve confirmation at refreshed revision");
  interruptEnhance = true;
  await render(<GenerationPanel />);
  await click('[data-action="regenerate-profile"]');
  const firstEnhance = requests.find(r => r.path === "/profiles/default/generate"); check(firstEnhance && enhanceReads === 0, "Lost acceptance is not silently resubmitted");
  await render(<div />); await render(<GenerationPanel />);
  await click('[data-action="retry-profile-generation"]'); await click('[data-action="refresh-profile-generation"]');
  await wait(() => document.body.textContent.includes("Generated"));
  const enhanceRequests = requests.filter(r => r.path === "/profiles/default/generate"); check(enhanceRequests.length === 2 && enhanceRequests[0].body.idempotencyKey === enhanceRequests[1].body.idempotencyKey, "Generation remount retry preserves durable operation");
  // Real component/service paths; mocks remain confined to HTTP and IPC edges.
  profiles[0] = { ...profiles[0], stage: "existing", homepageLinks: { "抖音": homepage } };
  await loadProfiles(true);
  useAppStore.setState({ workspace: { path: "/fixture/local" }, activeSessionId: "visible-chat", runningSessions: {}, draftConfiguration: { providerId: "p", modelId: "chosen" }, providers: [{ id: "p", enabled: true, models: [{ id: "chosen" }] }], providerModels: {}, recentModels: [], settings: {} });
  Object.assign(api, {
    createNexcutStyle: async name => { styleCreates++; check(name.startsWith("Homepage-") && name.length <= 80, "Unique safe style asset"); return name; },
    nexcutStyleLearning: async (name, command) => { check(command.action === "record-final" && command.input.source === "homepage" && command.input.projectId.length <= 100, "Owned homepage corpus metadata"); return {}; },
    createSession: async input => { check(input.providerId === "p" && input.modelId === "chosen", "Pinned selected chat model"); return { session: { id: "owned-style-agent" } }; },
    getSession: async id => ({ session: { id, projectPath: "/fixture/local", providerId: "p", modelId: "chosen", messages: [] } }),
    prompt: async input => { localPrompts++; check(input.sessionId === "owned-style-agent", "Real local session dispatch"); return { accepted: true }; },
  });
  enhanceMode = "failed";
  await render(<div />); await render(<GenerationPanel />);
  await click('[data-action="regenerate-profile"]'); await click('[data-action="refresh-profile-generation"]'); await wait(() => document.querySelector('[data-action="retry-profile-generation"]'));
  check(styleCreates === 0 && localPrompts === 0, "Admission/observation never adopts samples");
  await click('[data-action="retry-profile-generation"]');
  await render(<div />); await render(<GenerationPanel />); await wait(() => document.querySelector('[data-action="retry-profile-generation"]'));
  await click('[data-action="retry-profile-generation"]'); await click('[data-action="refresh-profile-generation"]'); await wait(() => document.querySelector('[data-action="adopt-homepage-style"]'));
  const retries = requests.filter(r => r.path.endsWith("/retry")); check(retries.length === 2 && retries[0].body.operationId === retries[1].body.operationId && retries.every(r => r.path.includes("enhance-job/retry")), "Failed-stage retry retains frozen root job and operation across remount");
  check(styleCreates === 0 && profiles[0].generation.status === "completed", "Owned corpus is still an explicit adoption; completed plan receipt retains its original three credits");
  await click('[data-action="adopt-homepage-style"]'); await wait(() => localPrompts === 1);
  check(styleCreates === 1 && profiles[0].styleId.startsWith("Homepage-") && useAppStore.getState().activeSessionId === "visible-chat", "Assign unique asset without switching conversation");
  await render(<div />); await render(<GenerationPanel />); await wait(() => document.querySelector('[data-action="adopt-homepage-style"]'));
  const adoptedButton = document.querySelector('[data-action="adopt-homepage-style"]');
  if (!adoptedButton.disabled) safetyFailures.push("Submitted homepage adoption must remain disabled after remount");
  if (!adoptedButton.disabled) await click('[data-action="adopt-homepage-style"]');
  check(styleCreates === 1 && localPrompts === 1, "Remount never replays adopted agent admission even if UI is incorrectly enabled");
  enhanceMode = "unknown";
  await observeProfileGeneration(await profileEnhancement.job("default", "enhance-job"));
  await render(<div />); await render(<GenerationPanel />);
  if (document.querySelector('[data-action="retry-profile-generation"], [data-action="regenerate-profile"]')) safetyFailures.push("Uncertain stage receipt requires manual reconciliation, never another paid admission");
  enhanceMode = "plain";
  const admission = await breakdownClient.start("source"); check(admission.status === "queued" && admission.inspiration.breakdownStatus === "analyzing", "Actual durable admission result");
  await breakdownClient.supplement("source", "Actual supplemented content");
  source = { ...source, breakdownStatus: "failed", breakdownError: "Upstream failed; credits refunded" };
  const requestsBeforeFailedCard = requests.filter(r => r.path.endsWith("/breakdown")).length;
  await render(<BreakdownInspector item={source} />);
  await wait(() => document.querySelector('[data-action="start-breakdown"]'));
  check(document.body.textContent.includes("Upstream failed; credits refunded"), "Refunded failure is visible and retryable");
  check(requests.filter(r => r.path.endsWith("/breakdown")).length === requestsBeforeFailedCard, "Failed card mount only observes");
  await click('[data-action="start-breakdown"]');
  await wait(() => !document.querySelector('[data-action="start-breakdown"]'));
  check(requests.filter(r => r.path.endsWith("/breakdown")).length === requestsBeforeFailedCard + 1, "Only explicit retry admits a new server-owned operation");
  source = { ...source, breakdownStatus: "ready", breakdownError: null };
  window.topicsStatus = "uncertain";
  source = { ...source, breakdown: { ...breakdown, profileId: "other" } };
  const otherProfileSource = source;
  await render(<BreakdownInspector item={otherProfileSource} />);
  await click('[data-action="regenerate-breakdown-topics"]');
  await render(<div />); await render(<BreakdownInspector item={otherProfileSource} />);
  await click('[data-action="regenerate-breakdown-topics"]');
  const topicRequests = requests.filter(r => r.path.endsWith("/breakdown/topics"));
  check(topicRequests.length === 2 && topicRequests[0].body.operationId === topicRequests[1].body.operationId, "Uncertain operation survives remount; only explicit retries");
  await new Promise(r => setTimeout(r, 80)); check(requests.filter(r => r.path.endsWith("/breakdown/topics")).length === 2, "No silent retry");
  const topicIds = () => requests.filter(r => r.path.endsWith("/breakdown/topics")).map(r => r.body.operationId);
  for (const failure of ["malformed", "credits", "timeout"]) {
    window.topicsStatus = failure;
    await click('[data-action="regenerate-breakdown-topics"]');
    await render(<div />); await render(<BreakdownInspector item={otherProfileSource} />);
    await click('[data-action="regenerate-breakdown-topics"]');
    check(topicIds().slice(-2).every(id => id === topicRequests[0].body.operationId), failure + " does not discard unresolved paid identity");
  }
  window.topicsStatus = "failed";
  await click('[data-action="regenerate-breakdown-topics"]');
  await render(<div />); await render(<BreakdownInspector item={otherProfileSource} />);
  await click('[data-action="regenerate-breakdown-topics"]');
  check(topicIds().at(-1) !== topicIds().at(-2), "Confirmed refunded failure creates a fresh operation after remount");
  window.topicsStatus = null;
  source = { ...source, breakdown };
  await render(<BreakdownInspector item={source} />);
  const visualCount = requests.filter(r => r.path.endsWith("/breakdown/visual")).length;
  await click('[data-action="visual-breakdown"]'); check(requests.filter(r => r.path.endsWith("/breakdown/visual")).length === visualCount, "Visual quote never dispatches analysis");
  window.visualStatus = "failed";
  await click('[data-action="visual-breakdown"]');
  window.visualStatus = "uncertain";
  await click('[data-action="visual-breakdown"]');
  await render(<div />); await render(<BreakdownInspector item={source} />);
  await click('[data-action="visual-breakdown"]');
  await click('[data-action="visual-breakdown"]');
  const visualIds = () => requests.filter(r => r.path.endsWith("/breakdown/visual")).map(r => r.body.operationId);
  check(visualIds().at(-3) !== visualIds().at(-2), "Visual refunded failure creates a new paid operation");
  check(visualIds().at(-2) === visualIds().at(-1), "Visual accepted unknown survives remount without re-admission");
  window.visualStatus = null;
  await click('[data-action="visual-breakdown"]'); await wait(() => document.body.textContent.includes("Observed white captions"));
  check(requests.filter(r => r.path.endsWith("/breakdown/visual")).length === visualCount + 4, "Only explicit quoted visual requests execute");
  check(!usableBreakdown({ ...source, breakdown: { ...breakdown, sourceQuality: "title" } }), "Title inference never accepted");
  check(!usableBreakdown({ ...source, breakdown: { oneLiner: "Malformed" } }), "Malformed payload quarantined");
  const fields = topicFromBreakdown(source, 0); check(fields.topicBrief.title !== source.title && fields.reference.mode === "structure", "Our topic and reference separated");
  let rejected = false; try { topicFromBreakdown({ ...source, breakdownStatus: "analyzing" }, 0); } catch { rejected = true; } check(rejected, "Blocked before ready");
  const [a, b] = await Promise.all([projectForBreakdown(source, 0), projectForBreakdown(source, 0)]); check(a === b, "Concurrent origin dedupe");
  openTopicProject(a); check(takeTopicStart(a) === true && takeTopicStart(a) === false, "Deliberate start handoff consumed once");
  const second = await projectForBreakdown(source, 1); check(second !== a, "Different topic indices distinct");
  const board = buildTopicBoard({ projects: currentFactory().projects, scripts: currentFactory().scripts, sources: [source, window.saved] });
  check(board.filter(c => c.project?.inspirationId === "source").length === 2, "Both breakdown topic projects preserved");
  check(!board.some(c => c.kind === "inspiration"), "Source/project and saved-origin no doubles");
  scenarios.push("evidence-inspector-seek-save-ready-gate-origin-dedupe");
  await render(<TopicBoard sources={[source]} onOpenSource={() => {}} onChanged={() => {}} />);
  await wait(() => document.querySelectorAll('[data-topic-card]').length >= 3).catch(error => { throw new Error(error.message + " cards=" + JSON.stringify(currentFactory().projects) + " DOM=" + document.body.textContent); });
  check(document.querySelectorAll('[data-board-column]').length === 3, "Three board columns");
  check(document.querySelector('[data-action="complete-topic"]') && ![...document.querySelectorAll('[data-topic-card] button')].some(n => n.textContent === "Archive"), "Explicit completion is available without restoring unrelated archive controls");
  // Keep the persistence regression independently of the card's simplified presentation.
  await setTopicProjectState(a, { manualStatus: "done" });
  check(currentFactory().projects.find(p => p.id === a).manualStatus === "done", "Explicit completion still persists");
  await setTopicProjectState(a, { archived: true });
  await wait(() => !document.querySelector('[data-topic-card="project:' + a + '"]'));
  check(currentFactory().projects.find(p => p.id === a).archived, "Explicit archive persists");
  scenarios.push("board-explicit-complete-and-retained-archive-service");
  await render(<IdeaComposer tx={factoryText("en")} onText={async item => { window.composed = item; }} onLink={(jobId, url) => { window.link = { jobId, url }; }} />);
  check(classifyIterationInput("Watch this https://example.com/v/2，copy!").kind === "link", "Shared-text extraction");
  check(classifyIterationInput("x".repeat(200)).kind === "script", "Own script detection");
  await input(factoryText("en").newInspiration, "Watch https://example.com/v/2，copy!"); await click('[data-action="add-idea"]');
  await wait(() => window.link); check(window.link.url === "https://example.com/v/2", "Only extracted URL submitted");
  check(!requests.some(r => /transcriptions.*quote|asr.*quote/.test(r.path)), "Explicit new link needs no historical consent dialog");
  scenarios.push("composer-shared-link-and-own-script-classification");
  window.linkCredits = true; window.composed = null;
  await input(factoryText("en").newInspiration, "https://www.douyin.com/video/1234567890123456789");
  const oldPending = window.link;
  await click('[data-action="add-idea"]'); await wait(() => window.composed);
  check(window.composed.breakdownStatus === "credits" && window.link === oldPending, "Zero-balance capture inserts the retained card without a fake pending job");
  const creditsCard = window.composed;
  window.linkCredits = false;
  let creditChanges = 0, recharge = null;
  const oldOpen = window.open; window.open = url => { recharge = url; return null; };
  await render(<TopicBoard sources={[creditsCard]} onOpenSource={() => {}} onChanged={() => creditChanges++} />);
  const creditSelector = '[data-topic-card="inspiration:credit-link"]';
  check(document.querySelector(creditSelector + ' [data-action="recharge-link"]'), "Retained credits card has a recharge action");
  check(document.querySelector(creditSelector + ' [data-action="retry-credit-link"]'), "Retained credits card has a retry action");
  await click(creditSelector + ' [data-action="recharge-link"]');
  check(recharge === "https://billing.example.invalid/topup" && creditChanges === 0, "Recharge only opens owned account billing, never admits work");
  for (const mode of ["credits", "timeout", "malformed"]) {
    window.linkRetryMode = mode;
    await click(creditSelector + ' [data-action="retry-credit-link"]');
    check(document.querySelector(creditSelector) && creditChanges === 0, mode + " retains card and never reports successful retry");
  }
  window.linkRetryMode = null;
  await click(creditSelector + ' [data-action="retry-credit-link"]');
  check(creditChanges === 1 && document.querySelector(creditSelector), "Explicit successful retry refreshes retained source without another card");
  window.open = oldOpen;

  await render(<ProfilesPage />);
  await saveProfile(baselineProfile("Third", "Third direction")); await saveProfile(baselineProfile("Fourth", "Fourth direction")); await saveProfile(baselineProfile("Fifth", "Fifth direction"));
  let capped = false; try { await saveProfile(baselineProfile("Sixth", "Sixth direction")); } catch { capped = true; } check(capped && profiles.length === 5, "Max five before request");
  switchProfile("default"); pausedPatch = true;
  const save = saveProfile({ ...baselineProfile("Stale rename", "Direction") }, profiles[0]).then(() => false, () => true);
  await wait(() => releasePatch); account = "other-owner"; window.dispatchEvent(new Event("nexcut-account-changed")); releasePatch(); check(await save, "Owner switch rejects pending write");
  scenarios.push("max-five-and-stale-owner-write");
  account = "owner"; pausedPatch = false;
  profiles = profiles.map((profile, index) => ({ ...profile, name: ["Science creator", "Everyday learning", "Studio notes", "Practical finance", "Weekly conversations"][index], positioning: { ...profile.positioning, identity: { text: "Share practical first-hand experience with clear examples and evidence.", source: "user" }, audience: { text: "Curious people starting to learn", source: "user" } } }));
  resetProfilesForTests(); await loadProfiles(); switchProfile("default");
  await render(<div className="profile-destination-fixture"><aside><AutoeditNav page="profiles" onNavigate={page => { window.profileNavigation = page; }} /></aside><ContentFactoryPage page="profiles" /></div>);
  check(document.querySelector('[data-nav="autoedit-profiles"]').getAttribute("aria-current") === "page", "Profiles has its own active navigation module");
  check(!document.querySelector('[data-profile-switcher]'), "Legacy sidebar picker is removed");
  await click('[data-nav="autoedit-assets"]'); check(window.profileNavigation === "avatars", "Assets destination remains independent");
  return { scenarios, safetyFailures, noRealNetwork: true, requests: requests.length };
};
window.iterationCreditsVisual = async language => {
  await i18n.changeLanguage(language);
  await render(<div />);
  await render(<main style={{ padding: 24 }}><TopicBoard sources={[{ id: "credit-link", title: "Retained link", body: "", sourceType: "link", profileId: "default", breakdownStatus: "credits" }]} onOpenSource={() => {}} onChanged={() => {}} /></main>);
  await wait(() => document.querySelector('[data-action="recharge-link"]'));
};
window.iterationRefundVisual = async language => {
  await i18n.changeLanguage(language);
  source = { ...source, breakdownStatus: "failed", breakdownError: "阶段失败，积分已退回，可重试" };
  await render(<div />);
  await render(<main style={{ padding: 24, maxWidth: 900, margin: "auto" }}><h1>{source.title}</h1><BreakdownInspector item={source} /></main>);
  await wait(() => document.querySelector('[data-action="start-breakdown"]'));
};
window.iterationLanguage = async language => { await i18n.changeLanguage(language); await new Promise(r => setTimeout(r, 50)); };
`;
  await build({ stdin: { contents: fixture, resolveDir: join(root, "apps/desktop"), sourcefile: "iteration-fixture.tsx", loader: "tsx" }, outfile: join(temp, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic", define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false" }, alias: Object.fromEntries(["react", "react-dom", "i18next", "react-i18next"].map(name => [name, join(root, "apps/desktop/node_modules", name)])), plugins: [{ name: "url-assets", setup(plugin) { plugin.onResolve({ filter: /\?url$/ }, args => ({ path: args.path, namespace: "url" })); plugin.onLoad({ filter: /.*/, namespace: "url" }, () => ({ contents: 'export default "unused.js"', loader: "js" })); } }], loader: { ".png": "dataurl", ".woff2": "dataurl", ".woff": "dataurl", ".ttf": "dataurl" }, nodePaths: [join(root, "apps/desktop/node_modules")] });
  const assets = join(root, "apps/desktop/out/renderer/assets"), css = (await readdir(assets)).find(name => /^index-.*\.css$/.test(name));
  assert.ok(css, "Built application stylesheet required for visual qualification");
  await writeFile(join(temp, "global.css"), await readFile(join(assets, css)));
  await writeFile(join(temp, "index.html"), '<!doctype html><html data-theme="dark" data-platform="darwin"><meta charset="utf-8"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="renderer.css"><style>html,body,#root{margin:0;height:100%;width:100%;overflow:hidden}.profile-destination-fixture{display:flex;height:100%;min-width:0}.profile-destination-fixture>aside{width:220px;flex:none;padding:24px 12px;border-right:1px solid var(--ds-border-subtle);background:var(--ds-bg-secondary)}.profile-destination-fixture>.nexcut-hub{flex:1;min-width:0}.profile-destination-fixture .page-frame{max-width:1100px}.cf-profiles-page{padding-top:28px}@media(max-width:600px){.profile-destination-fixture>aside{display:none}.profile-destination-fixture .page-frame{padding:20px 16px}}</style><body><div id="root"></div><script type="module" src="renderer.js"></script></body></html>');
  await writeFile(join(temp, "main.cjs"), `const { app, BrowserWindow } = require("electron"); const fs = require("node:fs"), path = require("node:path"); app.setPath("userData", path.join(__dirname, "profile")); app.whenReady().then(async () => { const win = new BrowserWindow({ show: false, width: 1280, height: 1000, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } }); const errors = []; win.webContents.on("console-message", event => { if (event.level === "error") errors.push(event.message); }); try { await win.loadFile(path.join(__dirname, "index.html")); const result = await win.webContents.executeJavaScript("window.iterationProbe()"); win.webContents.debugger.attach("1.3"); for (const language of ["en", "zh-CN"]) { await win.webContents.executeJavaScript("window.iterationLanguage(" + JSON.stringify(language) + ")"); for (const theme of ["dark", "light"]) for (const width of [1280, 390]) { await win.webContents.executeJavaScript("document.documentElement.dataset.theme="+JSON.stringify(theme)); await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 1000, deviceScaleFactor: 1, mobile: false }); const layout = await win.webContents.executeJavaScript('({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,cards:document.querySelectorAll("[data-profile-card]").length,legacy:!!document.querySelector("[data-profile-switcher]"),buttonRadius:getComputedStyle(document.querySelector("[data-action=new-profile]")).borderRadius,headerTop:document.querySelector(".cf-page-head").getBoundingClientRect().top})'); if (layout.scroll > layout.width || layout.cards !== 5 || layout.legacy || parseFloat(layout.buttonRadius) < 8 || layout.headerTop < 0) throw new Error("Responsive overflow: " + JSON.stringify(layout)); const screenshot = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }); fs.writeFileSync(path.join(__dirname, "profiles-" + language + "-" + theme + "-" + width + ".png"), Buffer.from(screenshot.data, "base64")); } } for (const language of ["en", "zh-CN"]) for (const theme of ["light", "dark"]) for (const width of [1280, 390]) { await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 1000, deviceScaleFactor: 1, mobile: false }); await win.webContents.executeJavaScript("document.documentElement.dataset.theme=" + JSON.stringify(theme)); await win.webContents.executeJavaScript("window.iterationRefundVisual(" + JSON.stringify(language) + ")"); const layout = await win.webContents.executeJavaScript('(() => { const b=document.querySelector("[data-action=start-breakdown]"),r=b.getBoundingClientRect();return {width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,label:b.textContent,disabled:b.disabled,right:r.right,left:r.left,bottom:r.bottom,busy:document.querySelector("[data-breakdown]").getAttribute("aria-busy")}; })()'); if (layout.scroll > width || layout.left < 0 || layout.right > width || layout.bottom > 1000 || layout.disabled || layout.busy !== "false" || layout.label !== (language === "en" ? "Retry" : "重试")) throw Error("Refunded card must be visible and retryable: " + JSON.stringify(layout)); const shot = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }); fs.writeFileSync(path.join(__dirname,"refund-"+language+"-"+theme+"-"+width+".png"),Buffer.from(shot.data,"base64")); } for (const language of ["en", "zh-CN"]) for (const theme of ["light", "dark"]) for (const width of [1280, 390]) { await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 1000, deviceScaleFactor: 1, mobile: false }); await win.webContents.executeJavaScript("document.documentElement.dataset.theme="+JSON.stringify(theme)); await win.webContents.executeJavaScript("window.iterationCreditsVisual("+JSON.stringify(language)+")"); const layout=await win.webContents.executeJavaScript('(() => { const b=document.querySelector("[data-action=recharge-link]"),r=document.querySelector("[data-action=retry-credit-link]"),a=b.getBoundingClientRect(),z=r.getBoundingClientRect();return {scroll:document.documentElement.scrollWidth,topup:b.textContent,retry:r.textContent,right:Math.max(a.right,z.right),bottom:Math.max(a.bottom,z.bottom),disabled:b.disabled||r.disabled}; })()'); if(layout.scroll>width || layout.right>width || layout.bottom>1000 || layout.disabled || layout.topup !== (language === "en" ? "Top up" : "充值") || layout.retry !== (language === "en" ? "Retry" : "重试")) throw Error("Retained credits actions clipped: "+JSON.stringify(layout)); const shot=await win.webContents.debugger.sendCommand("Page.captureScreenshot",{format:"png",captureBeyondViewport:true}); fs.writeFileSync(path.join(__dirname,"credits-"+language+"-"+theme+"-"+width+".png"),Buffer.from(shot.data,"base64")); } win.webContents.debugger.detach(); if (errors.length) throw new Error("Console errors: " + errors.join("\\n")); console.log("ITERATION_PROBE " + JSON.stringify(result)); app.exit(0); } catch(error) { console.error(error.stack || error); app.exit(1); } });`);
  const env = { ...process.env, HOME: join(temp, "home") }; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(join(root, "apps/desktop/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron"), [join(temp, "main.cjs")], { env, stdio: ["ignore", "pipe", "pipe"] });
  let output = ""; for (const stream of [child.stdout, child.stderr]) { stream.setEncoding("utf8"); stream.on("data", chunk => { output += chunk; }); }
  const timer = setTimeout(() => child.kill("SIGKILL"), 80000);
  let code; try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); } finally { clearTimeout(timer); }
  assert.equal(code, 0, output.slice(-10000));
  const line = output.split(/\r?\n/).find(value => value.startsWith("ITERATION_PROBE ")); assert.ok(line, output);
  const result = JSON.parse(line.slice("ITERATION_PROBE ".length)); assert.equal(result.scenarios.length, 6); assert.equal(result.noRealNetwork, true);
  console.log("Iteration CDP screenshots: " + temp);
  assert.deepEqual(result.safetyFailures, [], "Generation safety regressions (remaining legacy paths and CDP matrix still execute)");
});
