import assert from "node:assert/strict";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { register } from "node:module";
register(new URL("./helpers/ts-import-hooks.mjs", import.meta.url));
const media = await import("../electron/main/nexcut-media.ts");

async function scratch(t) {
  const root = await mkdtemp(join(tmpdir(), "nexcut-media-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

const reply = (bytes, type) => async () => new Response(bytes, { status: 200, headers: { "content-type": type } });

test("idea media is saved once, typed by its content, and served from nexcut-media://", async (t) => {
  const root = await scratch(t);
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    return url.includes("cover") ? reply(new Uint8Array([1, 2, 3]), "image/webp")() : reply(new Uint8Array(10), "video/mp4")();
  };
  const first = await media.saveIdeaMedia(root, "idea_1", { cover: "https://cdn.example/cover", video: "https://cdn.example/v" }, fetchImpl);
  assert.deepEqual(first, { cover: "nexcut-media://ideas/idea_1/cover.webp", video: "nexcut-media://ideas/idea_1/video.mp4" });
  await media.saveIdeaMedia(root, "idea_1", { cover: "https://cdn.example/cover", video: "https://cdn.example/v" }, fetchImpl);
  assert.equal(calls.length, 2, "stored media is not downloaded again");
  assert.deepEqual((await readdir(join(root, "idea_1"))).sort(), ["cover.webp", "video.mp4"]);

  const whole = await media.serveMediaRequest(root, new Request("nexcut-media://ideas/idea_1/video.mp4"));
  assert.equal(whole.status, 200);
  assert.equal(whole.headers.get("content-type"), "video/mp4");
  const part = await media.serveMediaRequest(root, new Request("nexcut-media://ideas/idea_1/video.mp4", { headers: { range: "bytes=2-5" } }));
  assert.equal(part.status, 206);
  assert.equal(part.headers.get("content-range"), "bytes 2-5/10");
  assert.equal((await part.arrayBuffer()).byteLength, 4);

  media.removeIdeaMedia(root, "idea_1");
  assert.deepEqual(media.localIdeaMedia(root, "idea_1"), {});
});

test("failed or unsafe sources are skipped, and only stored files can be requested", async (t) => {
  const root = await scratch(t);
  const fetchImpl = async (url) => url.includes("expired") ? new Response("", { status: 498 })
    : url.includes("html") ? new Response("<html>", { headers: { "content-type": "text/html" } })
      : reply(new Uint8Array([1]), "image/jpeg")();
  assert.deepEqual(await media.saveIdeaMedia(root, "i2", { cover: "https://x/expired" }, fetchImpl), {}, "an expired link keeps the remote URL");
  assert.deepEqual(await media.saveIdeaMedia(root, "i2", { cover: "https://x/html" }, fetchImpl), {}, "a page is not an image");
  assert.deepEqual(await media.saveIdeaMedia(root, "i2", { cover: "http://x/plain.jpg" }, fetchImpl), {}, "only https sources");
  assert.deepEqual(await media.saveIdeaMedia(root, "i2", { video: "https://x/video" }, fetchImpl), {}, "an image is not a video");
  assert.throws(() => media.assertIdeaId("../etc"), /idea id/);
  // Dot segments are resolved by URL parsing; whatever remains stays inside the media folder.
  for (const url of ["nexcut-media://ideas/../secret/cover.jpg", "nexcut-media://ideas/i2/../../x/cover.jpg", "nexcut-media://ideas/%2e%2e/cover.jpg"]) {
    const resolved = media.resolveMediaRequest(root, url);
    assert.ok(resolved === null || resolved.path.startsWith(root + "/"), url);
  }
  for (const url of [
    "nexcut-media://ideas/i2/..%2F..%2Fx.jpg",
    "nexcut-media://ideas/i2/notes.txt",
    "nexcut-media://other/i2/cover.jpg",
    "nexcut-media://ideas/i2/cover.jpg/extra",
  ]) {
    assert.equal(media.resolveMediaRequest(root, url), null, url);
  }
  assert.equal((await media.serveMediaRequest(root, new Request("nexcut-media://ideas/i2/cover.jpg"))).status, 404);
});
