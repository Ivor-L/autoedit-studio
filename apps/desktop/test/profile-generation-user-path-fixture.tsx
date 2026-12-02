import React from "react";
import { createRoot } from "react-dom/client";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { api } from "../src/lib/api";
import { ProfilesPage } from "../src/features/content-factory/ProfilesPage";
import { ProfileGenerationObserver } from "../src/features/content-factory/ProfileGenerationObserver";
import { TopicBoardWorkspace } from "../src/features/content-factory/TopicBoardWorkspace";
import { baselineProfile } from "../src/features/content-factory/profiles";
import { activeCreatorProfile, loadProfiles, profileGenerationJob, resetProfilesForTests } from "../src/features/content-factory/profileStore";
import { profileScope } from "../src/features/content-factory/profileScope";
import { profileEditorText } from "../src/features/content-factory/profileEditorText";
import "../src/features/autoedit/autoedit.css";
import "../src/features/content-factory/content-factory.css";
import "../src/features/content-factory/iteration.css";
import "../src/styles/tokens.css";
import "../src/styles/ui-kit.css";

// Only IPC and HTTP are supplied here. Components, stores, scope fences and timers are real.
const check = (value, message) => { if (!value) throw Error(message); };
const frame = () => new Promise(resolve => setTimeout(resolve, 35));
const wait = async (predicate, label, timeout = 5000) => {
  const end = Date.now() + timeout;
  while (!predicate()) { if (Date.now() > end) throw Error("Timed out: " + label); await frame(); }
};
const node = selector => { const value = document.querySelector(selector); check(value, "Missing " + selector); return value; };
const click = async selector => { const value = node(selector); check(!value.disabled, "Disabled " + selector); value.click(); await frame(); };
const input = async (label, text) => {
  const value = node('[aria-label="' + label + '"]');
  Object.getOwnPropertyDescriptor(value.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, "value").set.call(value, text);
  value.dispatchEvent(new Event("input", { bubbles: true })); await frame();
};
const make = (id, name) => ({ ...baselineProfile(name, "Explain useful science"), id, revision: 1, createdAt: "2026-12-01", updatedAt: "2026-12-01" });
const home = "https://www.douyin.com/user/fixture";
const sourced = (text, source = "inferred") => ({ text, source });
const requests = [], external = [], ipc = [], unexpected = [];
let account = "owner", mode = "ok", rows = [make("default", "Default creator")], sequence = 0;
const jobs = new Map(), admissions = new Map(), retryReceipts = new Map(), pendingReads = [];
let releaseAdmission, failDelete = false;
const response = (data, status = 200) => new Response(JSON.stringify({ ok: status < 400, data, ...(status === 402 ? { error: { code: "ERR_BAL_INSUFFICIENT", message: "Insufficient credits" } } : {}) }), { status });
const current = () => rows.find(p => p.id === "created");
const replace = profile => { rows = rows.map(p => p.id === profile.id ? profile : p); };
const generates = () => requests.filter(r => r.path.endsWith("/generate"));
const mutations = () => requests.filter(r => r.method !== "GET");
Object.assign(api, {
  nexcutAccountStatus: async () => ({ loggedIn: true, user: { id: account }, rechargeUrl: "https://billing.invalid/top-up" }),
  listNexcutStyles: async () => [], loadNexcutFactory: async () => ({ version: 1, scripts: [], projects: [] }), saveNexcutFactory: async () => {},
  createSession: async () => { ipc.push("createSession"); throw Error("Generation must not run a local Agent"); },
  prompt: async () => { ipc.push("prompt"); throw Error("Generation must not prompt a local Agent"); },
});
window.open = url => { external.push(String(url)); return null; };
window.fetch = async (url, init = {}) => {
  const parsed = new URL(String(url)), path = parsed.pathname.replace("/api/cloud/content", ""), method = init.method || "GET", body = init.body ? JSON.parse(init.body) : null;
  requests.push({ path, method, body, profileId: parsed.searchParams.get("profileId") });
  if (path === "/profiles" && method === "GET") return response({ profiles: rows, defaultProfileId: account === "owner" ? "default" : "other" });
  if (path === "/profiles" && method === "POST") {
    check(!("memory" in body) && !("generation" in body), "Generic create excludes readonly generation and memory");
    const profile = { ...body, memory: [], id: "created", revision: 1, createdAt: "2026-12-01", updatedAt: "2026-12-01" };
    rows.push(profile); return response({ profile });
  }
  if (path === "/profiles/created" && method === "DELETE") {
    if (failDelete) return new Response(JSON.stringify({ ok: false, error: { code: "ERR_DELETE_FAILED", message: "Controlled delete failure" } }), { status: 500 });
    rows = rows.filter(p => p.id !== "created"); return response({});
  }
  if (path === "/profiles/created" && method === "PATCH") {
    const previous = current(); check(body.expectedRevision === previous.revision, "PATCH revision fence");
    check(!("generation" in body.input) && !("memory" in body.input), "PATCH excludes readonly generation and memory");
    const profile = { ...previous, ...body.input, revision: previous.revision + 1 }; replace(profile); return response({ profile });
  }
  if (path === "/profiles/created/generate" && method === "POST") {
    check(Object.keys(body).join() === "idempotencyKey" && /^[A-Za-z0-9_-]{16,80}$/.test(body.idempotencyKey), "Direct generation body");
    if (mode === "credits") { replace({ ...current(), generation: { status: "credits" } }); return response({}, 402); }
    let job = admissions.get(body.idempotencyKey);
    if (!job) {
      job = { profileId: "created", jobId: "generation-" + ++sequence, quoteId: "internal", status: "queued", credits: 3, result: { stages: { plan: { status: "completed", credits: 3 }, suggest: { status: "pending", credits: 0 }, collect: { status: "pending", credits: 0 } }, corpus: [] } };
      admissions.set(body.idempotencyKey, job); jobs.set(job.jobId, job);
    }
    replace({ ...current(), generation: { status: job.status, jobId: job.jobId } });
    if (mode === "lost") throw TypeError("Controlled lost acknowledgement");
    if (mode === "malformedAdmission") return response({ ...job, profileId: "foreign" });
    if (mode === "pendingAdmission") return new Promise(resolve => { releaseAdmission = () => resolve(response(job)); });
    return response(job);
  }
  if (/^\/profiles\/created\/enhance\/jobs\/[^/]+\/retry$/.test(path) && method === "POST") {
    const rootId = path.split("/")[5], job = jobs.get(rootId); check(job, "Retry frozen root job");
    check(Object.keys(body).join() === "operationId", "Retry body cannot request new stages or completed deductions");
    if (!retryReceipts.has(body.operationId)) retryReceipts.set(body.operationId, { ...job, status: "queued" });
    if (mode === "lostRetry") throw TypeError("Controlled lost retry acknowledgement");
    const resumed = retryReceipts.get(body.operationId); jobs.set(rootId, resumed);
    replace({ ...current(), generation: { status: "queued", jobId: rootId } }); return response(resumed);
  }
  if (/^\/profiles\/created\/enhance\/jobs\/[^/]+$/.test(path) && method === "GET") {
    const job = jobs.get(path.split("/")[5]); check(job, "Read owned admitted job");
    if (mode === "malformedRead") return response({ ...job, profileId: "foreign", status: "completed" });
    if (mode === "malformedJobRead") return response({ ...job, status: "completed", credits: -1, result: [] });
    if (mode === "staleJobRead") return response({ ...job, jobId: "obsolete-job", status: "completed" });
    if (mode === "timeoutRead" || mode === "holdRead") return new Promise(resolve => { pendingReads.push({ resolve, job: structuredClone(job), signal: init.signal }); });
    return response(job);
  }
  if (path === "/topics/batches/latest" && method === "GET") {
    const p = current(); check(p.generation.status === "completed", "Recommendations cannot read unfinished generation");
    const brief = { version: 1, recommendationId: "recommended", batchId: "batch", directionId: p.id, directionRevision: p.revision, title: "A practical experiment from collected material", angle: "Test the evidence", audience: p.positioning.audience.text, goal: "Explain", platform: "抖音", format: "短视频", reason: "From generated discovery sources", outline: ["Question", "Experiment", "Result"], missingEvidence: [], sources: [{ id: "collected", title: "Collected experiment", platform: "抖音", summary: "Observed controlled experiment", evidence: "text" }], createdAt: "2026-12-01" };
    return response({ batch: { id: "batch", directionId: p.id, directionRevision: p.revision, sourceCount: 1, stale: false, createdAt: "2026-12-01", items: [{ id: "recommended", brief, feedback: "none" }] } });
  }
  unexpected.push({ method, path }); throw Error("Unmocked HTTP boundary");
};
const i18n = createInstance(); await i18n.init({ lng: "en", resources: {} });
const root = createRoot(document.getElementById("root"));
const render = async content => { root.render(<I18nextProvider i18n={i18n}>{content}</I18nextProvider>); await frame(); };
const recommendations = <TopicBoardWorkspace view="recommendations" onViewChange={() => {}} onCreateTopic={async () => {}} onOpenRadar={() => {}} existingTopics={[]}>{null}</TopicBoardWorkspace>;
const page = (recommend = false) => render(<><ProfileGenerationObserver /><ProfilesPage />{recommend && recommendations}</>);
const open = () => click('[data-profile-card="created"] [data-action="open-profile-detail"]');
const tx = profileEditorText("en");
async function create(existing = false) {
  await loadProfiles(); await page(); await click('[data-action="new-profile"]');
  check(document.querySelectorAll('.cf-profile-progress li').length === 4, "Four guided steps");
  await click('[data-action="profile-next"]'); check(document.querySelector('[data-profile-step="0"]'), "Name required");
  await input(tx.name, "Everyday science"); await click('.cf-profile-platform-chips button');
  if (existing) await click('[role="radiogroup"] button:last-child');
  await click('[data-action="profile-next"]');
  if (existing) await input("Douyin · " + tx.homepage, home);
  await click('[data-action="profile-skip"]');
  await click('[data-action="profile-next"]'); check(document.querySelector('[data-profile-step="2"]'), "Direction required");
  await input(tx.direction, "Explain everyday science through experiments");
  await click('[aria-label="' + tx.format + '"] button:nth-child(2)');
  await click('[data-action="profile-next"]'); await click('[aria-label="' + tx.tone + '"] button');
  const save = node('[data-action="save-profile"]'); save.click(); save.click();
  await wait(() => !document.querySelector('[data-profile-editor]'), "Created editor closes");
  check(requests.filter(r => r.method === "POST" && r.path === "/profiles").length === 1 && generates().length === 1, "One create and one direct generation despite double click");
  check(current().direction === "Explain everyday science through experiments" && current().positioning.identity.text === "", "Direction never overwrites identity");
  check(current().positioning.tone.text === "专业严谨" && current().positioning.format.text === "短视频", "Tone and content format are separate wire fields");
  check(profileScope().profileId === "created" && document.querySelector('[data-profile-card="created"]'), "Created profile appears immediately and is selected deliberately");
}
function complete(status = "completed", unknownStage = false) {
  const before = current(), job = jobs.get(before.generation.jobId);
  if (status === "completed") {
    const audience = before.positioning.audience.source === "user" && before.positioning.audience.text ? before.positioning.audience : sourced("Curious beginners who want practical evidence");
    const next = { ...before, revision: before.revision + 1, positioning: { ...before.positioning, identity: sourced("A hands-on science explainer"), differentiation: sourced("Real experiments, not unverified claims"), audience, pillars: ["Daily experiments", "Common misconceptions", "Useful measurements"] },
      generatedFields: { "positioning.pillars": [sourced("Daily experiments"), sourced("Common misconceptions"), sourced("Useful measurements")], "sources.keywords": [sourced("daily science"), sourced("practical experiments")], "sources.creators": [sourced("hands-on science educators")] },
      audiencePains: [sourced("Too much unexplained jargon")], audienceInterests: [sourced("Repeatable home experiments")],
      style: { openings: [sourced("What happens if we test this?", Object.keys(before.homepageLinks).length ? "link" : "inferred"), sourced("Here is a common misconception")], rhythm: sourced("Question, evidence, concise explanation"), signatures: [sourced("Try the evidence yourself")] },
      platformNotes: { "抖音": sourced("Show the result before the explanation") }, compliance: [sourced("Do not present experiments as medical advice")],
      sources: { ...before.sources, keywords: ["daily science", "practical experiments"], creators: [{ name: "hands-on science educators", enabled: true }] },
      generation: { status, jobId: job.jobId } };
    replace(next); job.result.profile = next;
  } else replace({ ...before, generation: { status, jobId: job.jobId } });
  job.status = status; job.result.stages = { plan: { status: "completed", credits: 3 }, suggest: { status: unknownStage ? "uncertain" : status === "failed" ? "failed" : "completed", credits: 0 }, collect: { status: status === "completed" ? "completed" : "pending", credits: 0 } };
  jobs.set(job.jobId, job);
}
const completePortrait = () => {
  complete();
  const portrait = { version: 1, ...Object.fromEntries(["identity", "style", "audience", "platforms", "preferences", "memory"].map(key => [key, [{ title: key, paragraphs: [{ text: "Real completed " + key + " portrait", source: "inferred", evidenceRefs: [] }] }]])) };
  replace({ ...current(), portrait });
};
const verifyEdges = () => {
  check(!unexpected.length, "No unexpected HTTP requests");
  check(!requests.some(r => /quote|\/enhance$/.test(r.path)), "No generation quote UI or compatibility execute endpoint");
  check(!ipc.length, "No local Agent or model invocation");
};
window.profileGenerationProbe = async scenario => {
  if (scenario === "credits") mode = "credits";
  if (scenario === "lost" || scenario === "malformed") mode = scenario === "lost" ? "lost" : "malformedAdmission";
  if (scenario === "timeout") mode = "timeoutRead";
  await create(scenario === "homepage");
  if (scenario === "loading-result") {
    await open();
    const detail=node('[data-profile-detail]');
    check(detail.querySelector('[data-profile-generation-loading] .cf-profile-generation-spinner'), "Real pending job shows loading animation");
    check(!detail.querySelector('.cf-profile-generation-stages,[data-action="refresh-profile-generation"],[data-profile-original-inputs],[data-profile-portrait]'), "Loading has no internals, raw inputs or stale result");
    const spinner=detail.querySelector('.cf-profile-generation-spinner');
    check(getComputedStyle(spinner).animationName==="cf-profile-loading-spin", "Loading uses actual CSS animation");
    completePortrait();
    await wait(()=>document.querySelectorAll('[data-profile-dimension]').length===6,"Automatic observation replaces loading with six-dimension result");
    check(!document.querySelector('[data-profile-generation-loading],[data-profile-original-inputs],.cf-profile-generation-stages,[data-action="refresh-profile-generation"],[data-action="regenerate-profile"]'),"Completed result stays quiet");
    check(generates().length===1&&mutations().length===2,"Open and automatic completion never re-admit or charge");
  } else if (scenario === "success") {
    check(["queued", "processing"].includes(activeCreatorProfile().generation.status), "Generation status is listed before completion");
    await page(true); await wait(() => document.querySelector('[data-profile-generating]'), "Generating recommendation gate");
    check(!requests.some(r => r.path === "/topics/batches/latest"), "No recommendation read before collection");
    replace({ ...current(), creativePreferences: "PRIVATE original preferences", boundaries: [sourced("PRIVATE boundary", "user")], styleId: "PRIVATE style", defaults: { avatarId: "hidden-avatar", charsPerSecond: 4.2 }, sources: { ...current().sources, schedule: "private-schedule" }, automation: { ...current().automation, maxCreditsPerRun: 17 } });
    complete(); await wait(() => activeCreatorProfile().generation.status === "completed", "Observer terminal reload");
    await wait(() => document.body.textContent.includes("A practical experiment from collected material"), "Recommendations available after collection");
    const beforeOpen = mutations().length;
    await open(); const detail = node('[data-profile-detail]');
    check(mutations().length === beforeOpen, "Opening a completed result is read-only");
    check(detail.textContent.includes("Inferred") && !detail.textContent.includes("From homepage"), "New-account generated fields are inferred, not fabricated homepage evidence");
    for (const text of ["A hands-on science explainer", "Real experiments, not unverified claims", "Daily experiments", "What happens if we test this?", "Show the result before the explanation", "Do not present experiments as medical advice"]) check(detail.textContent.includes(text), "Generated detail field present: " + text);
    check(!/PRIVATE|daily science|hands-on science educators/.test(detail.textContent), "Original inputs and discovery configuration stay hidden");
    const hidden = structuredClone({ direction: current().direction, creativePreferences: current().creativePreferences, boundaries: current().boundaries, styleId: current().styleId, defaults: current().defaults, sources: current().sources, automation: current().automation });
    check(!document.querySelector('[data-profile-original-inputs]'), "Legacy generated result is not raw configuration");
    const audience = '[data-sourced-field="Audience"]';
    await click(audience + ' [data-action="edit-generated-field"]'); await input("Audience", "My explicitly chosen audience");
    await click(audience + ' [data-action="save-generated-field"]');
    await wait(() => current().positioning.audience.source === "user", "Audience PATCH provenance");
    const patch = requests.filter(r => r.method === "PATCH").at(-1); check(patch.body.input.positioning.audience.text === "My explicitly chosen audience" && patch.body.input.positioning.audience.source === "user", "Explicit sourced field edit persists as user");
    check(!detail.querySelector('[data-action="regenerate-profile"]'), "Completed detail shows only the result, not generation controls");
    check(current().positioning.audience.text === "My explicitly chosen audience", "Explicit result edit retained");
    await click('[data-sourced-field="Audience pains 1"] [data-action="remove-generated-field"]');
    check(current().audiencePains[0].text === "" && current().audiencePains[0].source === "user", "Explicit inferred removal persists user provenance");
    await click('[data-sourced-field="Content pillars 1"] [data-action="edit-generated-field"]'); await input("Content pillars 1", "My result pillar");
    await click('[data-sourced-field="Content pillars 1"] [data-action="save-generated-field"]');
    check(current().positioning.pillars[0] === "My result pillar", "Legacy generated content pillars remain editable");
    for (const patch of requests.filter(r => r.method === "PATCH")) for (const [key, value] of Object.entries(hidden)) check(JSON.stringify(patch.body.input[key]) === JSON.stringify(value), "Result editing preserves hidden " + key);
  } else if (scenario === "homepage") {
    complete();
    const job = jobs.get(current().generation.jobId);
    job.result.stages.homepage_0 = { status: "completed", credits: 0 };
    job.result.stages.asr_0 = { status: "completed", credits: 0 };
    job.result.corpus = [{ id: "owned-homepage", profileId: "created", text: "Original owned homepage transcript with concrete experiments and evidence. ".repeat(5), textKind: "transcript", homeUrl: home, sourceUrl: "https://www.douyin.com/video/123", provenance: "own_homepage_verified_creator" }];
    job.result.styleExtraction = { execution: "desktop_agent", requiresLocalDistillation: true, corpusIds: ["owned-homepage"] };
    await wait(() => activeCreatorProfile().generation.status === "completed", "Homepage generation completed"); await open();
    const detail = node('[data-profile-detail]');
    check(detail.textContent.includes("From homepage") && detail.textContent.includes("Inferred"), "Verified homepage and inferred provenance are distinct");
    check(!detail.querySelector('.cf-profile-generation-stages,[data-action="adopt-homepage-style"],[data-action="refresh-profile-generation"]'), "Completed portrait hides internal pipeline and style adoption controls");
  } else if (scenario === "blocks") {
    complete(); await wait(() => activeCreatorProfile().generation.status === "completed", "Completed profile"); await open();
    const headings = [...node('[data-profile-detail]').querySelectorAll('section > h3')].map(n => n.textContent);
    for (const heading of ["Identity", "Audience", "Writing style", "Platforms", tx.boundaries]) check(headings.includes(heading), "Readable legacy result block: " + heading);
    check(headings.some(text => /memory/i.test(text)), "Eighth profile block must display empty experience memory, not replace it with goals");
    check(headings.length === 6 && current().memory.length === 0, "Six readable legacy result blocks; new experience memory is empty");
  } else if (scenario === "credits") {
    check(activeCreatorProfile().generation.status === "credits", "402 retains created profile");
    await click('[data-profile-card="created"] [data-action="recharge-profile"]'); check(external.length === 1 && external[0] === "https://billing.invalid/top-up", "Recharge opens only controlled billing URL");
    const key = generates()[0].body.idempotencyKey; mode = "ok";
    await click('[data-profile-card="created"] [data-action="retry-profile-generation"]');
    check(generates().length === 2 && generates()[1].body.idempotencyKey === key && rows.length === 2 && admissions.size === 1, "Recharge retry reuses created profile and operation");
  } else if (scenario === "lost" || scenario === "malformed") {
    check(activeCreatorProfile().generation.status === "uncertain", "Invalid or lost acknowledgement is not success");
    const count = generates().length, key = generates()[0].body.idempotencyKey;
    await render(<div />); await page(); await new Promise(r => setTimeout(r, 2200)); check(generates().length === count, "Remount never silently replays paid admission");
    mode = "ok"; await click('[data-profile-card="created"] [data-action="retry-profile-generation"]');
    check(generates().length === 2 && generates()[1].body.idempotencyKey === key && admissions.size === 1, "Explicit retry preserves one admitted job");
  } else if (scenario === "timeout") {
    await wait(() => pendingReads.some(r => !r.signal.aborted), "Current-scope observer read starts");
    const read = pendingReads.find(r => !r.signal.aborted), started = Date.now();
    await wait(() => read.signal.aborted, "Real bounded read timeout", 12000);
    check(Date.now() - started >= 9000, "Read aborted by real timeout, not a scope remount");
    check(generates().length === 1 && mutations().length === 2 && activeCreatorProfile().generation.status === "queued", "Timed-out GET never replays generation or fabricates terminal state");
    mode = "ok"; complete(); await wait(() => activeCreatorProfile().generation.status === "completed", "Observation recovers without mutation", 5000);
  } else if (["malformedRead", "malformedJobRead", "staleJobRead"].includes(scenario)) {
    const accepted = profileGenerationJob("created");
    mode = scenario; await new Promise(r => setTimeout(r, 2400));
    check(activeCreatorProfile().generation.status === "queued" && generates().length === 1, "Foreign, malformed or obsolete job cannot update profile or replay admission");
    check(profileGenerationJob("created").jobId === accepted.jobId && profileGenerationJob("created").status === accepted.status, "Invalid observation cannot poison the accepted job receipt");
    mode = "ok"; complete(); await wait(() => activeCreatorProfile().generation.status === "completed", "Valid observation recovery");
  } else if (scenario === "failed") {
    complete("failed"); await wait(() => activeCreatorProfile().generation.status === "failed", "Failed-stage observer update");
    const rootId = current().generation.jobId; mode = "lostRetry";
    await click('[data-profile-card="created"] [data-action="retry-profile-generation"]');
    await render(<div />); await page(); mode = "ok";
    await wait(() => document.querySelector('[data-profile-card="created"] [data-action="retry-profile-generation"]'), "Explicit retry after lost acknowledgement");
    await click('[data-profile-card="created"] [data-action="retry-profile-generation"]');
    const retries = requests.filter(r => r.path.endsWith("/retry"));
    check(retries.length === 2 && retries.every(r => r.path.endsWith('/' + rootId + '/retry')) && retries[0].body.operationId === retries[1].body.operationId, "Retry preserves frozen root and receipt across remount");
    check(generates().length === 1 && retryReceipts.size === 1 && jobs.get(rootId).credits === 3 && jobs.get(rootId).result.stages.plan.credits === 3, "No completed-stage re-admission; unchanged server deduction receipt");
    const observed = profileGenerationJob("created");
    check(observed.jobId === rootId && observed.credits === 3 && observed.result.stages.plan.status === "completed" && observed.result.stages.plan.credits === 3, "Renderer retains frozen completed-stage deduction receipt");
  } else if (scenario === "stale") {
    mode = "holdRead"; await wait(() => pendingReads.length, "Pending old-owner GET");
    const old = current(); complete(); const terminal = jobs.get(old.generation.jobId);
    account = "other-owner"; rows = [make("other", "Other account creator")]; window.dispatchEvent(new Event("nexcut-account-changed"));
    await wait(() => profileScope().accountId === "other-owner", "Account changed");
    for (const pending of pendingReads) pending.resolve(response(terminal)); await frame();
    check(activeCreatorProfile().id === "other" && !document.body.textContent.includes("Everyday science") && generates().length === 1, "Late old-account response discarded without generation replay");
  } else if (scenario === "staleAdmission") {
    complete(); await wait(() => activeCreatorProfile().generation.status === "completed", "Completed prior job"); replace({...make("created", "Everyday science"),generation:undefined}); await loadProfiles(true); await open(); mode = "pendingAdmission";
    const button = node('[data-profile-detail] [data-action="regenerate-profile"]'); button.click(); await wait(() => releaseAdmission, "Pending paid acknowledgement");
    account = "other-owner"; rows = [make("other", "Other account creator")]; window.dispatchEvent(new Event("nexcut-account-changed"));
    await wait(() => profileScope().accountId === "other-owner", "New owner ready"); releaseAdmission(); await frame();
    check(activeCreatorProfile().id === "other" && !document.querySelector('[data-profile-detail]') && generates().length === 2, "Late old-owner paid acknowledgement cannot leak or switch scope");
  } else if (scenario === "delete") {
    completePortrait(); await wait(() => activeCreatorProfile().generation.status === "completed", "Completed deletable result"); await open();
    const remove = '[role="dialog"] .autoedit-dialog-foot .autoedit-act.danger';
    const before = mutations().length;
    await click(remove); check(mutations().length === before, "Delete requires a second confirmation");
    failDelete = true; await click(remove);
    check(document.querySelector('[data-profile-detail]') && current(), "Failed deletion retains result");
    await wait(() => document.querySelector('[data-profile-detail] .cf-error'), "Delete failure is actionable");
    failDelete = false; await click(remove); await click(remove);
    await wait(() => !document.querySelector('[data-profile-card="created"]') && !document.querySelector('[data-profile-detail]'), "Confirmed removal closes result and removes card");
    check(activeCreatorProfile().id === "default" && generates().length === 1, "Delete returns to default without paid work");
    await click('[data-profile-card="default"] [data-action="open-profile-detail"]');
    check(!document.querySelector(remove), "Default profile cannot be deleted");
  } else if (scenario === "unknown") {
    complete("failed", true); await wait(() => activeCreatorProfile().generation.status === "failed", "Uncertain stage observed");
    await render(<div />); resetProfilesForTests(); mode = "holdRead"; await loadProfiles(true); await page(); await open();
    check(!document.querySelector('[data-action="retry-profile-generation"],[data-action="regenerate-profile"]'), "No paid retry before restoring the failed job recovery fence");
    const job = jobs.get(current().generation.jobId);
    await wait(() => pendingReads.length, "Restoring terminal job is a GET");
    for (const pending of pendingReads) pending.resolve(response(job));
    await wait(() => profileGenerationJob("created"), "Restored terminal recovery fence");
    check(!document.querySelector('[data-action="retry-profile-generation"],[data-action="regenerate-profile"]'), "Unknown stage requires reconciliation, not paid retry or regeneration");
    check(mutations().length === 2, "Restoring unknown-stage result never repeats paid work");
  }
  verifyEdges(); return { scenario, requests: requests.length, mutations: mutations().length, noRealNetwork: true, noAgent: true };
};
window.profileGenerationAnimation = async phase => {
  if (phase === "loading") { await create(); await open(); }
  if (phase === "completed") {
    completePortrait();
    await wait(() => document.querySelectorAll('[data-profile-dimension]').length === 6, "Observer automatically replaces loading with six dimensions");
    check(!document.querySelector('[data-profile-generation-loading]'), "Completed result removes both loaders");
  }
  const detail = node('[data-profile-detail]'), spinner = detail.querySelector('.cf-profile-generation-spinner');
  check(!detail.querySelector('[data-profile-original-inputs],.cf-profile-generation-stages,[data-action="refresh-profile-generation"],[data-action="adopt-homepage-style"],[data-action="regenerate-profile"]'), "Animation and result never disclose internals or generation controls");
  check(mutations().length === 2 && generates().length === 1, "Opening and observing never POST paid work");
  verifyEdges();
  return { phase, dimensions: detail.querySelectorAll('[data-profile-dimension]').length, loading: Boolean(spinner), busy: detail.querySelector('[data-profile-generation-loading]')?.getAttribute("aria-busy"), animation: spinner ? getComputedStyle(spinner).animationName : null, transform: spinner ? getComputedStyle(spinner).transform : null, animationTime: spinner?.getAnimations()[0]?.currentTime ?? null, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, mutations: mutations().length };
};
window.profileGenerationVisual = async (language, view) => {
  if (!current()) { await create(true); complete(); await wait(() => activeCreatorProfile().generation.status === "completed", "Visual fixture generated"); }
  await render(<div />); await i18n.changeLanguage(language);
  const jobId = [...jobs.keys()].at(-1);
  replace({ ...current(), generation: { status: "completed", jobId } });
  await loadProfiles(true); await page();
  if (view === "detail") await open();
  if (view === "generating") { mode = "holdRead"; replace({ ...current(), generation: { status: "processing", jobId: current().generation.jobId } }); await loadProfiles(true); }
  if (view === "credits") { replace({ ...current(), generation: { status: "credits" } }); await loadProfiles(true); }
  await frame(); verifyEdges();
};
window.profileGenerationLayout = () => {
  const rect = element => { const r = element.getBoundingClientRect(); return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; };
  const dialog = document.querySelector('[role="dialog"]'), body = dialog?.querySelector('.autoedit-dialog-body');
  const container = dialog || node('[data-profiles-page]');
  return { width: innerWidth, documentWidth: document.documentElement.scrollWidth, container: rect(container), scrollWidth: body?.scrollWidth ?? container.scrollWidth, clientWidth: body?.clientWidth ?? container.clientWidth, buttons: [...container.querySelectorAll('button')].filter(n => n.getClientRects().length).map(rect), sourcedFields: container.querySelectorAll('[data-sourced-field]').length, cards: document.querySelectorAll('[data-profile-card]').length };
};
