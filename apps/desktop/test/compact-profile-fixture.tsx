import React from "react";
import { createRoot } from "react-dom/client";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { api } from "../src/lib/api";
import { ProfileEditor } from "../src/features/content-factory/ProfileEditor";
import { ProfilesPage } from "../src/features/content-factory/ProfilesPage";
import { baselineProfile } from "../src/features/content-factory/profiles";
import { loadProfiles, resetProfilesForTests, saveProfile, switchProfile } from "../src/features/content-factory/profileStore";
import { profileScope, setProfileScope } from "../src/features/content-factory/profileScope";
import { profileEditorText } from "../src/features/content-factory/profileEditorText";
import "../src/features/autoedit/autoedit.css";
import "../src/features/content-factory/content-factory.css";
import "../src/styles/tokens.css";
import "../src/styles/ui-kit.css";

const check = (value, message) => { if (!value) throw Error(message); };
const same = (a, b, message) => check(JSON.stringify(a) === JSON.stringify(b), message);
const wait = async (predicate) => { const end = Date.now() + 4000; while (!predicate()) { if (Date.now() > end) throw Error("Timed out: " + predicate); await new Promise(resolve => requestAnimationFrame(resolve)); } };
const frame = () => new Promise(resolve => setTimeout(resolve, 50));
const click = async selector => { const node = document.querySelector(selector); check(node, "Missing " + selector); node.click(); await frame(); };
const input = async (label, value) => { const node = document.querySelector('[aria-label="' + label + '"]'); check(node, "Missing input " + label); const prototype = node.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(prototype, "value").set.call(node, value); node.dispatchEvent(new Event("input", { bubbles: true })); await frame(); };
const make = (id, name = id) => ({ ...baselineProfile(name, "Teach useful science"), id, revision: 7, createdAt: "2026-12-01", updatedAt: "2026-12-01" });
const rich = make("rich", "Research studio");
Object.assign(rich, {
  stage: "existing", platforms: ["抖音", "Historical platform"], styleId: "Archived style",
  homepageLinks: { "Custom Douyin key": "https://www.douyin.com/user/fixture", "Original Bilibili key": "https://space.bilibili.com/123" },
  boundaries: [{ text: "Never invent evidence", source: "review" }, { text: "Respect source permissions", source: "link" }],
  sources: { keywords: ["science"], creators: [{ name: "Preserved", accountRef: "id", enabled: false, unknownMetadata: "keep" }], platforms: ["B站"], transcriptionMode: "server", schedule: "manual" },
  automation: { enabled: true, frequency: "daily", topicsPerRun: 9, maxCreditsPerRun: 80, dailyCredits: 99, monthlyCredits: 123, dailyRequests: 6, monthlyRequests: 15, notify: false, unknownSetting: "retain" },
  defaults: { avatarId: "avatar-keep", presetId: "preset-keep", charsPerSecond: 4.2, editChoices: { materials: "mine", preset: "preset-keep", bgm: true, trim: false }, unknownDefault: "keep" },
  memory: [{ id: "memory", kind: "topic", text: "Observed evidence", stage: "observed", confirmedByUser: false, evidence: [{ type: "review", refId: "review", at: "2026-12-01" }] }],
});
rich.positioning = { ...rich.positioning, identity: { text: "Teach useful science", source: "link" }, audience: { text: "Curious beginners", source: "inferred" }, goal: { text: "Explain clearly", source: "review" }, resources: { text: "Original research", source: "link" }, valueProposition: { text: "Practical evidence", source: "inferred" }, format: { text: "Video essay", source: "review" }, pillars: ["Measurement", "Daily life"] };
let profiles = [make("default", "Default creator"), structuredClone(rich)], sequence = 0, account = "owner", pause = false, release, rejectPatch = false, styleFailure = false, rejectCreate = false; 
const requests = [], ipc = [];
const writes = () => requests.filter(request => request.method !== "GET");
Object.assign(api, {
  nexcutAccountStatus: async () => ({ loggedIn: true, billing: true, user: { id: account, name: account } }),
  listNexcutStyles: async () => { ipc.push("styles"); if (styleFailure) throw Error("Fixture styles unavailable"); return [{ name: "Plain voice" }]; },
  loadNexcutFactory: async () => ({ version: 1, scripts: [], projects: [] }), saveNexcutFactory: async () => {},
});
window.fetch = async (url, init = {}) => {
  const path = new URL(String(url)).pathname.replace("/api/cloud/content", "");
  const method = init.method || "GET", body = init.body ? JSON.parse(init.body) : null;
  requests.push({ path, method, body });
  let data;
  if (path === "/profiles" && method === "GET") data = { profiles, defaultProfileId: "default" };
  else if (path === "/profiles" && method === "POST") { if (rejectCreate) return new Response(JSON.stringify({ ok: false, error: { code: "UNAVAILABLE", message: "Create unavailable" } }), { status: 503 }); check(!("memory" in body), "Generic save must not submit memory"); const profile = { ...body, memory: [], id: "new-" + ++sequence, revision: 1, createdAt: "2026-12-01", updatedAt: "2026-12-01" }; profiles.push(profile); data = { profile }; }
  else if (path.endsWith("/generate") && method === "POST") {
    const id = path.split("/")[2], profile = profiles.find(p => p.id === id); check(profile, "Owned generated profile");
    profile.generation = { status: "queued", jobId: "generate-" + id };
    data = { jobId: "generate-" + id, profileId: id, quoteId: "internal", status: "queued", credits: 2, result: { stages: {} } };
  }
  else if (path.startsWith("/profiles/") && method === "PATCH") {
    check(!("memory" in body.input), "Memory confirmation stays separate");
    const previous = profiles.find(profile => path === "/profiles/" + profile.id); check(previous, "Owned profile");
    if (pause) await new Promise(resolve => { release = resolve; });
    if (rejectPatch || previous.revision !== body.expectedRevision) return new Response(JSON.stringify({ ok: false, error: { code: "REVISION_CONFLICT", message: "Revision conflict" } }), { status: 409 });
    const profile = { ...previous, ...body.input, revision: previous.revision + 1 }; profiles = profiles.map(value => value.id === profile.id ? profile : value); data = { profile };
  } else if (path.startsWith("/profiles/") && method === "DELETE") { check(path !== "/profiles/default", "Default cannot be deleted"); profiles = profiles.filter(profile => path !== "/profiles/" + profile.id); data = {}; }
  else throw Error("Unexpected network edge: " + path);
  return new Response(JSON.stringify({ ok: true, data }), { status: 200 });
};
const i18n = createInstance(); await i18n.init({ lng: "en", resources: {} });
const root = createRoot(document.getElementById("root"));
const render = async element => { root.render(<I18nextProvider i18n={i18n}>{element}</I18nextProvider>); await frame(); };
const page = () => render(<ProfilesPage />);
const cancel = () => click('[data-action="profile-cancel"]');
const open = id => click('[data-profile-card="' + id + '"] [data-action="open-profile-detail"]');
const edit = async id => { await open(id); check(!document.querySelector('[data-profile-detail] input, [data-profile-detail] textarea, [data-profile-detail] select'), "Detail is read-only"); await click('[data-action="edit-profile"]'); };
const next = () => click('[data-action="profile-next"]');
const last = async () => { while (Number(document.querySelector('[data-profile-step]').dataset.profileStep) < 3) await next(); };
const closeDetail = () => click('[data-action="profile-detail-close"]');
const tx = profileEditorText("en");

window.compactProbe = async () => {
  const scenarios = [];
  await loadProfiles(); await page(); await click('[data-action="new-profile"]');
  check(document.querySelector('[data-profile-step="0"]') && document.querySelectorAll('.cf-profile-progress li').length === 4, "Four-step guided create");
  check(!document.querySelector("[data-profile-editor] h3"), "Step navigation has no duplicate heading");
  check(!document.querySelector('[data-profile-enhancement], [data-action="confirm-profile-memory"], input[type="number"], details'), "Operational UI removed, not hidden");
  await input(tx.name, "Discard me"); await cancel(); check(!writes().length, "Cancel never saves");
  await click('[data-action="new-profile"]'); await next();
  check(document.documentElement.textContent.includes(tx.required) && !writes().length, "Name required before continuing");
  await input(tx.name, "Science creator");
  check(document.querySelector('[aria-label="' + tx.name + '"]').maxLength === 100, "Name bound");
  await click('.cf-profile-platform-chips button'); await click('.cf-profile-platform-chips button'); await click('.cf-profile-platform-chips button');
  check(document.querySelectorAll('.cf-profile-platform-chips [aria-pressed="true"]').length === 1, "Shared platform chips toggle without duplication");
  await click('[role="radiogroup"] button:last-child'); await next();
  const linkLabel = "Douyin · " + tx.homepage;
  await input(linkLabel, "javascript:alert(1)"); await next();
  check(document.documentElement.textContent.includes(tx.homepageInvalid) && !writes().length, "Unsafe link rejected without request");
  await input(linkLabel, "https://www.douyin.com/user/fixture");
  await click('[data-action="profile-back"]'); check(document.querySelector('[aria-label="' + tx.name + '"]').value === "Science creator", "Back retains draft");
  await next(); check(document.querySelector('[aria-label="' + linkLabel + '"]').value.includes("fixture"), "Links prefill after back"); await next();
  await next(); check(document.documentElement.textContent.includes(tx.required) && !writes().length, "Direction required at intent step");
  await input(tx.direction, "  "); await next(); check(!writes().length && document.querySelector('[data-profile-step="2"]'), "Whitespace direction rejected");
  check(document.querySelector('[aria-label="' + tx.direction + '"]').maxLength === 2000, "Direction bound");
  await input(tx.direction, "Explain useful science");
  await click('[aria-label="' + tx.goal + '"] button'); await click('[aria-label="' + tx.format + '"] button');
  await input(tx.resources, "First-hand experiments"); await next(); await click('[aria-label="' + tx.tone + '"] button');
  await input(tx.boundaries, "No invented claims\n");
  check(document.querySelector('[aria-label="' + tx.boundaries + '"]').value.endsWith("\n"), "Typing a newline retains the next boundary row");
  await input(tx.boundaries, "No invented claims\nNo invented claims");
  const saveButton = document.querySelector('[data-action="save-profile"]'); saveButton.click(); saveButton.click(); await wait(() => !document.querySelector('[data-profile-editor]'));
  check(writes().filter(r => r.path === "/profiles").length === 1 && writes().filter(r => r.path.endsWith("/generate")).length === 1 && profiles.length === 3, "Double click creates and admits generation only once");
  check(profiles[2].stage === "existing" && profiles[2].platforms.length === 1 && profiles[2].homepageLinks["抖音"].includes("fixture") && profiles[2].boundaries.length === 1, "Explicit choices saved");
  check(profiles[2].direction === "Explain useful science" && profiles[2].positioning.identity.text === "" && profiles[2].positioning.goal.text === "涨粉" && profiles[2].positioning.format.text === "图文" && profiles[2].positioning.tone.text === "专业严谨", "Direction, identity, format and tone have separate fields");
  check(profileScope().profileId === "new-1", "Deliberate create retains existing completion semantics");
  scenarios.push("guided-create-cancel-required-back-platform-goal-format-tone-doubleclick");

  await open("rich"); check(profileScope().profileId === "new-1", "Whole card opens detail without switching");
  check(document.querySelector('[data-profile-detail]') && !document.querySelector('[data-profile-editor]'), "Card opens readable detail, not editor");
  check(document.documentElement.textContent.includes("Curious beginners") && document.documentElement.textContent.includes("Archived style") && !document.documentElement.textContent.includes('"positioning"'), "Grouped identity audience style summaries, no JSON");
  await click('[data-action="edit-profile"]'); check(document.querySelector('[data-profile-step="0"]'), "Edit uses same wizard");
  await input(tx.name, "Research updated"); await next();
  check(document.querySelector('[aria-label="' + linkLabel + '"]').value === rich.homepageLinks["Custom Douyin key"], "Legacy homepage key is prefilled without renaming");
  await next(); check(document.querySelector('[aria-label="' + tx.goal + ' · ' + tx.custom + '"]').value === "Explain clearly", "Custom goal prefilled exactly");
  await next(); check(document.querySelector('[aria-label="' + tx.style + '"]').textContent.includes("Archived style"), "Unavailable style preserved in options");
  await click('[data-action="save-profile"]'); await wait(() => document.querySelector('[data-profile-detail]'));
  const saved = profiles.find(profile => profile.id === "rich");
  check(profileScope().profileId === "new-1" && saved.revision === 8 && saved.name === "Research updated", "Inactive edit never switches");
  for (const key of ["platforms", "stage", "homepageLinks", "positioning", "boundaries", "styleId", "sources", "automation", "defaults", "memory"]) same(saved[key], rich[key], "Untouched " + key + " survives exactly");
  await closeDetail(); await edit("rich");
  await click('.cf-profile-platform-chips button'); // deselect Douyin
  await last(); await click('[aria-label="' + tx.tone + '"] button'); await click('[aria-label="' + tx.tone + '"] button');
  await click('[data-action="profile-back"]'); await input(tx.goal + " · " + tx.custom, "Changed goal"); await input(tx.goal + " · " + tx.custom, rich.positioning.goal.text);
  await next(); await input(tx.boundaries, "Never invent evidence\nA new boundary"); await click('[data-action="save-profile"]'); await wait(() => document.querySelector('[data-profile-detail]'));
  const changed = profiles.find(profile => profile.id === "rich");
  same(changed.homepageLinks, rich.homepageLinks, "Platform deselection never erases or rekeys links");
  same(changed.positioning, rich.positioning, "Reverted edits preserve all inferred/link/review metadata");
  same(changed.boundaries, [{ text: "Never invent evidence", source: "review" }, { text: "A new boundary", source: "user" }], "Boundary edits retain existing provenance");
  await closeDetail(); await edit("rich");
  await click('.cf-profile-platform-chips button'); // reselect Douyin without losing its original key
  await next(); await input(linkLabel, "x");
  check(document.querySelector('[aria-label="' + linkLabel + '"]').value === "x", "Legacy link binding remains stable while URL is incomplete");
  await input(linkLabel, rich.homepageLinks["Custom Douyin key"]); await last(); await click('[data-action="save-profile"]'); await wait(() => document.querySelector('[data-profile-detail]'));
  same(profiles.find(p => p.id === "rich").homepageLinks, rich.homepageLinks, "Editing and reverting legacy link retains keys and values exactly");
  await closeDetail(); scenarios.push("card-detail-edit-prefill-inactive-source-hidden-data-homepage-roundtrip");

  await open("default"); check(!document.querySelector('.cf-profile-delete'), "Default protected"); await closeDetail();
  await open("rich"); await click('.cf-profile-delete button'); check(!requests.some(request => request.method === "DELETE"), "Delete requires confirmation"); await closeDetail();
  await click('[data-action="new-profile"]'); await input(tx.name, "Delete candidate"); await next(); await click('[data-action="profile-skip"]');
  await input(tx.direction, "Temporary"); await next(); await click('[data-action="save-profile"]'); await wait(() => !document.querySelector('[data-profile-editor]'));
  await open("new-2"); await click('.cf-profile-delete button'); await click('.cf-profile-delete button'); await wait(() => !document.querySelector('[data-profile-detail]'));
  check(!profiles.some(profile => profile.id === "new-2") && requests.filter(request => request.method === "DELETE").length === 1 && profileScope().profileId === "default", "Confirmed delete falls back safely");
  await open("rich"); await click('[data-action="detail-switch-profile"]'); check(profileScope().profileId === "rich", "Explicit detail switch changes scope"); await closeDetail(); switchProfile("default");
  scenarios.push("optional-social-skip-default-protected-confirm-delete-explicit-switch");

  await edit("rich"); rejectPatch = true; await input(tx.name, "Conflict rename"); await last(); await click('[data-action="save-profile"]'); await wait(() => document.querySelector('[role="alert"]'));
  check(!document.querySelector('[data-action="save-profile"]').disabled && profiles.find(profile => profile.id === "rich").name !== "Conflict rename", "Conflict visible and recoverable"); rejectPatch = false; await cancel(); await closeDetail();
  await render(<ProfileEditor existing={profiles.find(profile => profile.id === "rich")} onClose={() => { window.staleClosed = true; }} />);
  await last(); const before = writes().length; setProfileScope("other-owner", "other", "other"); await click('[data-action="save-profile"]');
  check(writes().length === before && !window.staleClosed && document.documentElement.textContent.includes(tx.stale), "Stale form blocked before request");
  await render(<div />); setProfileScope("owner", "default", "default"); await page(); await edit("rich"); pause = true; await input(tx.name, "Pending old account"); await last(); await click('[data-action="save-profile"]'); await wait(() => release);
  check(document.querySelector('[data-action="save-profile"]').disabled && document.querySelector('[data-action="profile-cancel"]').disabled, "Busy locked");
  account = "other-owner"; window.dispatchEvent(new Event("nexcut-account-changed")); release(); await wait(() => !document.querySelector('[data-profile-editor]'));
  check(profileScope().accountId !== "owner", "Late response never adopts old account scope"); pause = false; release = undefined;
  account = "owner"; resetProfilesForTests(); await loadProfiles(); await page();
  scenarios.push("revision-conflict-stale-form-inflight-owner-busy-fences");

  // Creation failures remain visible and leave all draft values editable.
  await click('[data-action="new-profile"]'); await input(tx.name, "Failed create"); await next(); await click('[data-action="profile-skip"]'); await input(tx.direction, "Try again later"); await last(); rejectCreate = true;
  await click('[data-action="save-profile"]'); await wait(() => document.querySelector('[role="alert"]'));
  check(document.documentElement.textContent.includes("Create unavailable") && !document.querySelector('[data-action="save-profile"]').disabled, "Create failure stays visible without automatic retry");
  const failedCount = writes().length; await frame(); check(writes().length === failedCount, "No automatic create retry"); rejectCreate = false; await cancel();
  // A refreshed revision cannot be paired with an older open draft.
  await edit("rich"); await last(); const revisionCount = writes().length; profiles.find(p => p.id === "rich").revision++; await loadProfiles(true); await click('[data-action="save-profile"]');
  check(writes().length === revisionCount && document.documentElement.textContent.includes(tx.stale), "Refreshed revision never authorizes stale draft overwrite"); await cancel(); await closeDetail();
  // Same-account active-profile changes also fence the open form.
  await edit("rich"); await last(); const switchCount = writes().length; switchProfile("new-1"); await click('[data-action="save-profile"]');
  check(writes().length === switchCount && document.documentElement.textContent.includes(tx.stale), "Active scope switch fences a draft"); await cancel(); await closeDetail();
  await saveProfile(baselineProfile("Fourth", "Direction")); await saveProfile(baselineProfile("Fifth", "Direction"));
  await wait(() => document.querySelector('[data-action="new-profile"]').disabled);
  const count = writes().length; let capped = false; try { await saveProfile(baselineProfile("Sixth", "Direction")); } catch { capped = true; }
  check(capped && writes().length === count && profiles.length === 5, "Five-profile cap UI and service");
  check(requests.every(request => /^\/profiles(?:\/[^/]+)?(?:\/generate|\/enhance\/jobs\/[^/]+)?$/.test(request.path)) && ipc.every(value => value === "styles"), "Only profile CRUD, automatic generation and read-only observation; no quotes or unrelated paid calls");
  styleFailure = true; await edit("rich"); await last(); await wait(() => document.documentElement.textContent.includes(tx.stylesUnavailable));
  check(document.querySelector('[aria-label="' + tx.style + '"]').textContent.includes("Archived style"), "Style read failure never clears current choice"); await cancel(); await closeDetail(); styleFailure = false;
  scenarios.push("max-five-no-paid-style-failure-visible");
  return { scenarios, requests: requests.length, noRealNetwork: true };
};
window.compactView = async (language, mode, step) => {
  await render(<div />); await i18n.changeLanguage(language); await page();
  if (mode === "detail") { await open("rich"); return; }
  if (mode === "edit") { await edit("rich"); } else { await render(<ProfileEditor onClose={() => { window.visualClosed = true; }} />); }
  const text = profileEditorText(language);
  if (step > 0 && mode !== "edit") await input(text.name, "Everyday science");
  for (let index = 0; index < step; index++) { if (index === 2 && mode !== "edit") await input(text.direction, "Share useful ideas with evidence"); await next(); }
  await frame();
};
window.compactLayout = () => {
  const rect = node => { const r = node.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom }; };
  const dialog = document.querySelector('[role="dialog"]'), body = dialog.querySelector('.autoedit-dialog-body'), footer = dialog.querySelector('.autoedit-dialog-foot');
  const stageChoice = dialog.querySelector(".cf-profile-stage-choice");
  if (stageChoice) { const r = stageChoice.getBoundingClientRect(), f = dialog.querySelector(".cf-profile-fields").getBoundingClientRect(); check(r.width < f.width - 20, "Account stage choices are compact, not full width"); }
  const visible = [...dialog.querySelectorAll('input, textarea, [role="combobox"], .cf-profile-chips button')].filter(node => node.getClientRects().length);
  return { viewport: { width: innerWidth, height: innerHeight }, dialog: rect(dialog), body: { ...rect(body), scrollWidth: body.scrollWidth, clientWidth: body.clientWidth, scrollHeight: body.scrollHeight, clientHeight: body.clientHeight }, footer: rect(footer), controls: visible.map(rect), documentWidth: document.documentElement.scrollWidth };
};

window.compactCardClick = async () => {
  await render(<div />); await i18n.changeLanguage("en"); await page();
  const card = document.querySelector('[data-profile-card="rich"]'), target = card.querySelector('[data-action="open-profile-detail"]');
  const r = card.getBoundingClientRect(), actual = document.elementFromPoint(r.x + r.width / 2, r.y + 30);
  check(actual === target || target.contains(actual), "Whole-card surface owns the hit target");
  const scope = profileScope().profileId;
  return { x: r.x + r.width / 2, y: r.y + 30, scope };
};
