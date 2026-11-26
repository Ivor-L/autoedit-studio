// 剪辑工作台：工具由本地剪辑引擎通过 MCP 提供（见 manifest.json）。
// 另外开一个只听 127.0.0.1 的小服务，让剪辑引擎用“用户在 NexCut 里选的模型”写剪辑计划、粗剪、拆解：
// 引擎 POST /complete {system, messages}，这里用 pi.agent.complete 以应用的默认模型完成，Key 不出应用。
// 地址和一次性口令写在 ~/.config/auto-edit-lab/app-model.json（仅本人可读），插件卸载时删除。
const http = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");

const BRIDGE_FILE = path.join(os.homedir(), ".config", "auto-edit-lab", "app-model.json");
let server = null;
let token = "";

async function currentModel() {
  const list = await pi.models.list();
  return list.find((m) => m.isDefault) || list[0] || null;
}

function send(res, code, body) {
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

async function handle(req, res) {
  if (req.headers["x-token"] !== token) return send(res, 403, { error: "bad token" });
  if (req.method === "GET" && req.url === "/model") {
    const m = await currentModel();
    return send(res, m ? 200 : 503, m ? { key: m.key, label: m.alias || m.label, provider: m.providerName, modelId: m.modelId }
      : { error: "NexCut 里还没有可用的模型" });
  }
  if (req.method === "POST" && req.url === "/complete") {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const input = JSON.parse(raw || "{}");
    const m = await currentModel();
    if (!m) return send(res, 503, { error: "NexCut 里还没有可用的模型" });
    let system = (input.system || "").trim() || undefined;
    const messages = (input.messages || [])
      .filter((x) => x && (x.role === "user" || x.role === "assistant") && typeof x.content === "string")
      .map((x) => ({ role: x.role, content: x.content }));
    if (system && system.length > 30_000 && messages[0]?.role === "user") {   // 宿主对 system 有 32KB 上限：太长就并进第一条消息
      messages[0] = { role: "user", content: `${system}\n\n---\n\n${messages[0].content}` };
      system = undefined;
    }
    const out = await pi.agent.complete({ modelKey: m.key, system, messages });
    return send(res, 200, { text: out.text, modelKey: out.modelKey, label: m.alias || m.label, usage: out.usage || null });
  }
  return send(res, 404, { error: "not found" });
}

async function onLoad() {
  token = crypto.randomBytes(24).toString("hex");
  server = http.createServer((req, res) => {
    handle(req, res).catch((err) => send(res, 500, { error: String((err && err.message) || err).slice(0, 500) }));
  });
  server.requestTimeout = 0;          // 写一份剪辑计划可能要两三分钟
  server.headersTimeout = 60_000;
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  fs.mkdirSync(path.dirname(BRIDGE_FILE), { recursive: true });
  fs.writeFileSync(BRIDGE_FILE, JSON.stringify({ port: server.address().port, token, pid: process.pid }), { mode: 0o600 });
}

async function onUnload() {
  try {
    const cur = JSON.parse(fs.readFileSync(BRIDGE_FILE, "utf8"));
    if (cur.token === token) fs.unlinkSync(BRIDGE_FILE);
  } catch {}
  if (server) { server.close(); server = null; }
}

// The provider declaration preserves its stable model identity, but the desktop's
// NexcutAccount owns login and per-request token refresh (VendorOAuth.resolveAuth).
// Never read account.json or mint a second plugin credential here. Export the
// required provider hook and fail explicitly if a generic provider flow reaches it.
async function onProviderOAuth() {
  const error = new Error("Sign in to NexCut from the account menu; model credentials are managed by the NexCut account.");
  error.code = "NEXCUT_ACCOUNT_MANAGED";
  throw error;
}

module.exports = { onLoad, onUnload, onProviderOAuth };
