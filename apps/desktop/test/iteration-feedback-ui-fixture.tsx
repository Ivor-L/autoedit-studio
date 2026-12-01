import React from "react";
import { createRoot } from "react-dom/client";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { StyleCloudSync } from "../src/features/content-factory/CalendarStyleSync";
import { PublishCopyView } from "../src/features/content-factory/ProjectAgent";
import { WorkTemplateButton } from "../src/features/content-factory/WorkTemplateButton";
import { CalendarWorkspace } from "../src/features/content-factory/CalendarWorkspace";
import { AccountBadge } from "../src/features/autoedit/AutoeditAccount";
import { useAutoeditText } from "../src/features/autoedit/text";
import "../src/features/autoedit/autoedit.css";
import { WeeklyReviewPanel } from "../src/features/content-factory/WeeklyReviewPanel";
import { activeCreatorProfile, loadProfiles } from "../src/features/content-factory/profileStore";
import { baselineProfile, type CreatorProfile, type ProfileMemoryAction } from "../src/features/content-factory/profiles";
import { currentFactory, useFactory } from "../src/features/content-factory/store";
import type { Inspiration } from "../src/features/content-factory/cloud";
import type { ContentReview } from "../src/features/content-factory/publishAnalytics";
import "../src/styles/tokens.css";
import "../src/styles/ui-kit.css";
import "../src/features/content-factory/project-agent.css";
import "../src/features/content-factory/publish-analytics.css";

interface RequestLog { path: string; method: string; body: Record<string, unknown> | null }
interface FeedbackProbe {
  ready: boolean;
  inspect: () => { requests: RequestLog[]; profile: CreatorProfile | null; scripts: ReturnType<typeof currentFactory>["scripts"]; projects: ReturnType<typeof currentFactory>["projects"]; errors: string[] };
}
declare global { interface Window { iterationFeedback: FeedbackProbe } }
function check(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
const requests: RequestLog[] = [], errors: string[] = [];
window.addEventListener("error", event => errors.push(event.message));
window.addEventListener("unhandledrejection", event => errors.push(String(event.reason)));
let profile: CreatorProfile = { ...baselineProfile("Creator voice", "Explain practical science"), id: "profile", revision: 1, styleId: "voice", defaults: { charsPerSecond: 5 }, createdAt: "2026-11-01T00:00:00Z", updatedAt: "2026-11-01T00:00:00Z" };
const review: ContentReview = { id: "review", projectId: "work", profileId: "profile", conclusion: "scale", cohorts: [], memoryEligible: true, uncertain: false, summary: "Evidence-backed result-first series", experiment: null };
let source: Omit<Inspiration, "origin"> & { origin: { kind: "review"; id: string } } = { id: "source", profileId: "profile", title: "Original science work", body: "", sourceType: "text", origin: { kind: "review", id: "review" } };
let admitted = false;

// Mock only the public HTTP boundary; real cloud clients, stores and components run unchanged.
window.fetch = async (input: RequestInfo | URL, init: RequestInit = {}) => {
  const url = new URL(String(input));
  check(url.origin === "http://127.0.0.1:47321", "Unexpected HTTP origin");
  const path = url.pathname.replace(/^\/api\/cloud\/content/, ""), method = init.method ?? "GET";
  const body = typeof init.body === "string" ? JSON.parse(init.body) as Record<string, unknown> : null;
  requests.push({ path, method, body });
  if (!path.startsWith("/profiles")) check(url.searchParams.get("profileId") === "profile", "Missing profile scope: " + path);
  let data: unknown;
  if (path === "/profiles" && method === "GET") data = { profiles: [profile], defaultProfileId: "profile" };
  else if (path === "/profiles/profile/writing-context" && method === "PUT") {
    check(body?.confirmed === true, "Snapshot confirmation missing");
    profile = { ...profile, revision: profile.revision + 1 }; data = { profile };
  } else if (path === "/profiles/profile/memory/actions" && method === "POST") {
    const action = body as unknown as ProfileMemoryAction;
    check(action.kind === "packaging" && action.stage === "observed" && action.refId === "user" && action.confirmed === true, "Pick must be a confirmed user observation");
    check(/^pick-[a-f0-9]{64}$/.test(action.id), "Stable pick identity");
    const memory = { id: action.id, kind: action.kind, text: action.text, stage: action.stage, evidence: [{ type: "user" as const, refId: "user", at: "2026-12-01T00:00:00Z" }], confirmedByUser: true };
    profile = { ...profile, revision: profile.revision + 1, memory: [...profile.memory, memory] }; data = { memory };
  } else if (path === "/inspirations/breakdown/quote" && method === "POST") {
    check(body?.mediaType === "text", "Text breakdown quote input"); data = { totalCredits: 3, sufficient: true, estimateOnly: true };
  } else if (path === "/reviews/quote" && method === "POST") {
    check(body?.weekStart === "2026-11-23", "Previous-week quote scope"); data = { totalCredits: 3, sufficient: true, estimateOnly: true };
  } else if (path === "/reviews/weekly" && method === "GET") {
    check(url.searchParams.get("weekStart") === "2026-11-23", "Previous-week summary scope");
    data = { profileId: "profile", weekStart: "2026-11-23", publishedCount: 7, completedCount: 8, productionSeconds: null, strongestContent: null, cohorts: [], experiment: null };
  } else if (path === "/inspirations/text" && method === "POST") {
    check(body?.asTemplate === true && JSON.stringify(body.origin) === JSON.stringify({ kind: "review", id: "review" }), "Template retains review provenance");
    check(body?.text === "Chosen result-first opening.\n\nSecond paragraph must survive.\n\nFinal paragraph must survive.", "Template uses the real final script, not its old opening");
    source = { ...source, body: String(body.text) }; data = { inspiration: source };
  } else if (path === "/inspirations/source/breakdown" && method === "POST") {
    check(requests.filter(item => item.path === path && item.method === "POST").length === 1, "One explicit breakdown admission");
    check(body === null, "Admission has no invented JSON contract"); admitted = true;
    source = { ...source, breakdownStatus: "analyzing" };
    data = { jobId: "job", status: "processing", inspirationIds: ["source"], inspiration: source };
  } else if (path === "/inspirations/source" && method === "GET") {
    check(admitted, "Read durable source only after explicit save");
    source = { ...source, breakdownStatus: "ready", actualCredits: 3, breakdown: {
      oneLiner: "Durable structure: result, proof, action", hook: { quote: "Chosen result-first opening.", type: "result-first", why: "The audience sees the outcome before the explanation." },
      segments: [{ role: "Hook", summary: "State the measured outcome" }, { role: "Proof", summary: "Demonstrate the evidence" }, { role: "Action", summary: "Give one reproducible next step" }],
      whyViral: { reusable: ["Evidence before advice"], notReusable: ["Do not copy the author's personal result"] }, commentNeeds: ["Show the measurement"], template: "[Outcome] → [Evidence] → [One next step]",
      topics: [{ title: "A different experiment you can reproduce", angle: "Show a new measurement", why: "Reuses structure, not the original title" }], sourceQuality: "text", profileId: "profile", profileRevision: profile.revision, model: "fixture-public-boundary", createdAt: "2026-12-01T00:00:00Z",
    } }; data = { inspiration: source };
  } else if (path === "/calendar" && method === "GET") data = { items: [], workerAvailable: false };
  else if (path === "/topics/library" && method === "GET") data = { items: [], nextCursor: null };
  else throw new Error("Unexpected HTTP boundary: " + method + " " + path);
  return new Response(JSON.stringify({ ok: true, data }), { status: 200, headers: { "Content-Type": "application/json" } });
};

const i18n = createInstance();
await i18n.init({ lng: new URL(location.href).searchParams.get("language") ?? "en", resources: { en: { translation: {} }, "zh-CN": { translation: {} } } });
await loadProfiles();
check(activeCreatorProfile()?.styleId === "voice", "Actual profileStore loads the baseline with styleId voice");
window.iterationFeedback = { ready: false, inspect: () => ({ requests, profile: activeCreatorProfile(), scripts: currentFactory().scripts, projects: currentFactory().projects, errors }) };
function Fixture() {
  const [panel, setPanel] = React.useState("style");
  const accountText = useAutoeditText();
  const { state } = useFactory(), work = state.projects.find(item => item.id === "work");
  return <I18nextProvider i18n={i18n}><main className="cf-project-page" style={{ padding: 16, maxWidth: 1000, margin: "0 auto" }}>
    <nav aria-label="Fixture surface" style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>{["style", "copy", "template", "weekly", "retained"].map(name => <button key={name} data-fixture-panel={name} onClick={() => setPanel(name)}>{name}</button>)}</nav>
    {panel === "style" && <StyleCloudSync name="voice" />}
    {panel === "copy" && work?.publishCopy && <PublishCopyView value={work.publishCopy} projectId="work" />}
    {panel === "template" && <WorkTemplateButton projectId="work" review={review} />}
    {panel === "retained" && <><div className="autoedit-account-sidebar" style={{ width: 230 }}><AccountBadge account={{ billing: true, loggedIn: true, balance: 1234, user: { id: "owner", name: "Creator" } }} tx={accountText} variant="sidebar" onLogin={() => {}} onChanged={() => {}} /></div><CalendarWorkspace accountId="owner" direction={null} /></>}
    {panel === "weekly" && <WeeklyReviewPanel profileId="profile" weekStart="2026-11-23" />}
  </main></I18nextProvider>;
}
createRoot(document.getElementById("root")!).render(<Fixture />);
window.iterationFeedback.ready = true;
