import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { catalogs } from "@pi-desktop/i18n";
import { Button } from "../src/components/ui";
import { api } from "../src/lib/api";
import { useEditChoices } from "../src/features/autoedit/EditOptions";
import { WorkPresenterStep } from "../src/features/content-factory/WorkPresenterStep";
import { WorkEditStep } from "../src/features/content-factory/WorkEditStep";
import { useProjectProgress } from "../src/features/content-factory/projectProgress";
import { currentFactory, ensureFactoryLoaded, patchProject, useFactory } from "../src/features/content-factory/store";
import { loadProfiles } from "../src/features/content-factory/profileStore";
import { baselineProfile } from "../src/features/content-factory/profiles";
import { factoryText } from "../src/features/content-factory/text";
import { scopeCreatorJobs } from "../src/features/creator/jobStatus";
import { createCreatorJobObserver, readCreatorStatus } from "../src/features/creator/jobObserver";
import "../src/styles/tokens.css";
import "../src/styles/base.css";
import "../src/styles/ui-kit.css";
import "../src/styles/settings.css";
import "../src/features/content-factory/content-factory.css";
import "../src/features/content-factory/work-workspace.css";

declare const __VIDEO_BASE64__: string;
const media = "data:video/webm;base64," + __VIDEO_BASE64__;
const errors: string[] = [], calls: { path: string; method: string }[] = [];
window.addEventListener("error", event => errors.push(event.message));
window.addEventListener("unhandledrejection", event => errors.push(String(event.reason)));
let presenterStatus = "queued", editStatus = "queued", now = Date.parse("2026-12-02T00:00:00Z");
let held: "presenter" | "edit" | null = null, release: (() => void) | undefined;
const preset = { id: "default", title: "Offline preset", tags: [], hooks: [], effectIds: [], base: "default", cover: null };
Object.assign(api, {
  loadNexcutFactory: async () => ({ version: 1, projects: [{ id: "work", title: "Offline video", profileId: "default", accountId: "owner", artifactAccountId: "owner", scriptId: "script", avatarId: "avatar", presenterMode: "avatar", autoEdit: false, createdAt: "2026-12-02" }], scripts: [{ id: "script", title: "Script", body: "A useful original script", projectId: "work", updatedAt: "2026-12-02" }] }),
  saveNexcutFactory: async () => {},
  nexcutAccountStatus: async () => ({ loggedIn: true, user: { id: "owner" } }),
});
window.fetch = async (input, init = {}) => {
  const url = new URL(String(input)), path = url.pathname, method = init.method || "GET";
  calls.push({ path, method });
  const cloud = (data: unknown) => Response.json({ ok: true, data });
  if (path.endsWith("/profiles")) return cloud({ profiles: [{ ...baselineProfile("Offline author", "Useful lessons"), id: "default", revision: 1, createdAt: "2026-12-02", updatedAt: "2026-12-02" }], defaultProfileId: "default", activeProfileId: "default" });
  if (path.endsWith("/avatars")) return cloud({ items: [{ id: "avatar", name: "Offline presenter", sourceType: "IMAGE", voiceUrl: "https://fixture.invalid/voice.wav" }] });
  if (path.endsWith("/quote")) return Response.json({ totalCredits: 5, estimateOnly: true, sufficient: true });
  if (path === "/api/presets") return Response.json([preset]);
  if (path === "/api/effects") return Response.json([]);
  if (path === "/api/cloud/content/presenter/jobs" && method === "POST") {
    if (held === "presenter") await new Promise<void>(resolve => { release = resolve; });
    return cloud({ jobId: "presenter", jobIds: ["presenter"], segmentCount: 1 });
  }
  if (path === "/api/cloud/content/presenter/jobs/presenter") return cloud({ jobId: "presenter", status: presenterStatus, videoUrl: presenterStatus === "completed" ? media : null, error: presenterStatus === "failed" ? "Controlled presenter failure" : null });
  if (path === "/api/uploads/from-url") return Response.json({ upload: "assets/uploads/presenter.webm" });
  if (path === "/api/jobs" && method === "POST") {
    if (held === "edit") await new Promise<void>(resolve => { release = resolve; });
    return Response.json({ id: "edit", status: "queued" });
  }
  if (path === "/api/jobs/edit") return Response.json({ id: "edit", status: editStatus, stage: "Offline rendering", progress: 0.5, video: editStatus === "done" ? media : null, drafts: [], error: editStatus === "failed" ? "Controlled edit failure" : null });
  if (path.endsWith("/calendar") || path.endsWith("/automation/runs") || path.endsWith("/automation/notices")) return cloud({ items: [] });
  throw Error("Unexpected fixture HTTP " + method + " " + path);
};
await ensureFactoryLoaded(); await loadProfiles(true); scopeCreatorJobs("owner");
const observer = createCreatorJobObserver("owner", { read: readCreatorStatus, now: () => now, notify: async () => {}, onError: (_kind, error) => { throw error; } });
const i18n = createInstance();
await i18n.init({ lng: "en", resources: { en: { translation: catalogs.en }, "zh-CN": { translation: catalogs["zh-CN"] } } });
const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
const wait = async (predicate: () => unknown, message: string) => {
  const end = performance.now() + 6000;
  while (!predicate()) { if (performance.now() > end) throw Error(message); await frame(); }
};
let mount = 0, visible = true;
const root = createRoot(document.getElementById("root")!);
function Steps() {
  const { state } = useFactory(), [stage, setStage] = useState<"presenter" | "edit">("presenter");
  const project = state.projects[0], script = state.scripts[0], progress = useProjectProgress(project, script, true);
  const edit = useEditChoices({ preset: "default", output: "video" });
  return <main style={{ padding: 20, maxWidth: 1200, margin: "auto" }}><nav><Button data-stage="presenter" onClick={() => setStage("presenter")}>Presenter</Button><Button data-stage="edit" onClick={() => setStage("edit")}>Edit</Button></nav>
    {stage === "presenter" ? <WorkPresenterStep project={project} script={script} choices={edit.choices} progress={progress} tx={factoryText(i18n.language)} /> : <WorkEditStep project={project} edit={edit} progress={progress} tx={factoryText(i18n.language)} />}
  </main>;
}
const render = () => root.render(<I18nextProvider i18n={i18n}>{visible ? <Steps key={mount} /> : null}</I18nextProvider>);
render();
Object.assign(window, { workAnimationFixture: {
  state: () => ({ errors, calls, project: currentFactory().projects[0] }),
  hold: (kind: "presenter" | "edit") => { held = kind; },
  release: async () => { await wait(() => release, "Missing pending admission"); held = null; release!(); release = undefined; await frame(); },
  tick: async () => { now += 20_000; for (let i = 0; i < 5; i++) { observer.tick(); await wait(() => !observer.pending(), "Observer did not settle"); } await frame(); },
  complete: (kind: "presenter" | "edit", status: string) => { if (kind === "presenter") presenterStatus = status; else editStatus = status; },
  remount: async () => { mount++; render(); await frame(); },
  patch: async (value: Parameters<typeof patchProject>[1]) => { patchProject("work", value); await frame(); },
  language: async (language: string) => { await i18n.changeLanguage(language); await frame(); },
  unmount: async () => { visible = false; render(); await frame(); observer.stop(); scopeCreatorJobs(null); },
} });
