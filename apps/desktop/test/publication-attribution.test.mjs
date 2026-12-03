import assert from "node:assert/strict";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

test("P3.4 publication freezes actual script opening and parameters without candidate inference", async t => {
 const f = await contentFactorySsr(t), { publicationAttribution: freeze } = await f.load("/src/features/content-factory/publicationAttribution.ts");
 const project = { id: "work", title: "Own topic", scriptId: "script", createdAt: "2026-12-01", avatarId: "avatar", editChoices: { preset: "serif" },
  writeDetails: { opening: "Unused generated opening" }, publishCopy: { platforms: [{ platform: "抖音", titles: ["Candidate title"], openings: ["Candidate opening"], covers: [] }] } };
 const script = { id: "script", title: "Chosen title", body: "  First paragraph.\nSame opening.\n\nLater body.  ", updatedAt: "2026-12-01" };
 const result = freeze(project, [script]);
 assert.equal(result.opening, "First paragraph.\nSame opening."); assert.equal(result.title, "Chosen title");
 assert.equal(result.topic.title, "Own topic"); assert.equal(result.avatarId, "avatar"); assert.equal(result.presetId, "serif");
 project.publishCopy.platforms[0].openings[0] = "Changed later"; script.body = "Changed later";
 assert.equal(result.opening, "First paragraph.\nSame opening."); assert.equal(result.publishCopy.platforms[0].openings[0], "Candidate opening");
 assert.equal(freeze({ ...project, presenterMode: "recorded" }, [script]).avatarId, undefined);
 assert.equal(freeze({ ...project, recordedVideo: { upload: "owned-video" } }, [script]).avatarId, undefined);
 const empty = freeze(project, []); assert.equal(empty.opening, undefined); assert.equal(empty.title, undefined);
 assert.equal(freeze(project, [{ ...script, projectId: "another-work" }]).opening, undefined);
 assert.equal(freeze(project, [{ ...script, body: "  ", title: " " }]).opening, undefined);
 assert.equal(freeze(project, [{ ...script, body: "x".repeat(5000), title: "t".repeat(1000) }]).opening.length, 2000);
 assert.equal(freeze(project, [{ ...script, body: "x".repeat(5000), title: "t".repeat(1000) }]).title.length, 300);
 assert.equal(freeze(project, [{ ...script, body: "First\r\n\r\nSecond" }]).opening, "First");
});
