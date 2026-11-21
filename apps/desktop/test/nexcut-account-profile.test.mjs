import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

// nexcut-account.ts uses constructor parameter properties, which Node's type stripping rejects,
// so bundle it with esbuild (only Node built-ins are imported) into a scratch module.
const root = fileURLToPath(new URL("../../../", import.meta.url));
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");
const out = join(await mkdtemp(join(tmpdir(), "nexcut-account-build-")), "nexcut-account.mjs");
await build({ entryPoints: [join(root, "apps/desktop/electron/main/nexcut-account.ts")], outfile: out, bundle: true, platform: "node", format: "esm", logLevel: "silent" });
const { NexcutAccount } = await import(pathToFileURL(out).href);

const BASE = "https://nexskill.invalid";

/** A NexCut account signed in with a fresh token file, talking to a scripted fake server. */
async function signedIn(t, handler) {
  const dir = await mkdtemp(join(tmpdir(), "nexcut-profile-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeFile(join(dir, "account.json"), JSON.stringify({
    base: BASE, accessToken: "acc-1", refreshToken: "ref-1", expiresAt: Math.floor(Date.now() / 1000) + 3600,
  }));
  const calls = [];
  const changes = [];
  const fetchImpl = async (url, init = {}) => {
    const call = { url: String(url), method: init.method, auth: init.headers?.Authorization, body: init.body };
    calls.push(call);
    const [status, json] = await handler(call, calls.length);
    return new Response(JSON.stringify(json), { status, headers: { "Content-Type": "application/json" } });
  };
  const account = new NexcutAccount({ openExternal: async () => {}, fetchImpl, dir, apiBase: BASE, onChange: (v) => changes.push(v) });
  return { account, calls, changes };
}

test("updateProfile sends only the changed fields to the content profile endpoint", async (t) => {
  const { account, calls, changes } = await signedIn(t, () => [200, { ok: true, data: { user: { name: "小林", avatar: "https://oss.atomx.top/a.png" } } }]);
  const user = await account.updateProfile({ name: "小林", avatarUrl: "https://oss.atomx.top/a.png", extra: "ignored" });
  assert.deepEqual(user, { name: "小林", avatar: "https://oss.atomx.top/a.png" });
  assert.equal(calls[0].url, `${BASE}/api/nexcut/content/profile`);
  assert.equal(calls[0].method, "PATCH");
  assert.equal(calls[0].auth, "Bearer acc-1");
  assert.deepEqual(JSON.parse(calls[0].body), { name: "小林", avatarUrl: "https://oss.atomx.top/a.png" });
  assert.deepEqual(changes, [true], "the renderer is told the account changed");
  await assert.rejects(account.updateProfile({}), /没有要修改的内容/);
});

test("updateProfile surfaces the server's message and refreshes a rejected token once", async (t) => {
  const { account, calls } = await signedIn(t, (call, n) => {
    if (call.url.endsWith("/oauth/token")) return [200, { access_token: "acc-2", refresh_token: "ref-2", expires_in: 3600 }];
    if (n === 1) return [401, { detail: { code: "ERR_AUTH_MISSING", message: "expired" } }];
    return [422, { ok: false, error: { code: "ERR_PROFILE_NAME", message: "名字需要 1–24 个字" } }];
  });
  await assert.rejects(account.updateProfile({ name: "x".repeat(30) }), /名字需要 1–24 个字/);
  assert.deepEqual(calls.map((call) => [call.url.replace(BASE, ""), call.auth]), [
    ["/api/nexcut/content/profile", "Bearer acc-1"],
    ["/oauth/token", undefined],
    ["/api/nexcut/content/profile", "Bearer acc-2"],
  ]);
});

test("uploadAvatar validates the image before uploading and returns the stored URL", async (t) => {
  const { account, calls } = await signedIn(t, () => [201, { ok: true, data: { url: "https://oss.atomx.top/avatars/1.png" } }]);
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
  assert.equal(await account.uploadAvatar(png, "/Users/me/头像.png", "image/png"), "https://oss.atomx.top/avatars/1.png");
  assert.equal(calls[0].url, `${BASE}/api/nexcut/content/uploads`);
  assert.equal(calls[0].method, "POST");
  assert.equal(calls[0].auth, "Bearer acc-1");
  assert.ok(calls[0].body instanceof FormData);
  assert.equal(calls[0].body.get("kind"), "image");
  assert.equal(calls[0].body.get("file").name, "头像.png", "only the file name leaves the machine, not the path");
  await assert.rejects(account.uploadAvatar(png, "a.gif", "image/gif"), /PNG、JPG、WebP/);
  await assert.rejects(account.uploadAvatar(new Uint8Array(5 * 1024 * 1024 + 1), "a.png", "image/png"), /5MB/);
  await assert.rejects(account.uploadAvatar(new Uint8Array(), "a.png", "image/png"), /请选择一张图片/);
  assert.equal(calls.length, 1, "rejected files are never uploaded");
});
