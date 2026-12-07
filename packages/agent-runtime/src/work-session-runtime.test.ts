import { createServer } from "node:http";
import { afterEach, expect, it } from "vitest";
import type { AgentTool } from "@earendil-works/pi-agent-core";
import type { AgentEventEnvelope, SessionPurpose, UiMessage } from "@pi-desktop/shared";
import { Type } from "typebox";
import { DEEPSEEK_MODELS } from "@earendil-works/pi-ai/providers/deepseek.models";
import { modelConfigFromPi } from "./model-capabilities.js";
import { BatchPlanner, withBatchTurn } from "./batch-planner.js";
import { withSessionExecutionGuard } from "./session-tool-policy.js";
import { DesktopAgentRuntime, type AgentRuntimeOptions, type RuntimeProviderConfig } from "./runtime.js";

const purpose: SessionPurpose = "nexcut-work-discussion";
const paid = ["submit_presenter", "submit_edit", "generate_scripts", "get_publish", "add_material"]
  .map(name => `plugin_autoedit_studio_autoedit_engine_${name}`);
const free = "plugin_nexcut_creator_nexcut_script_check";
const unsafe = [...paid, "mcp_readonly_alias", "plugin_browser_http", "GenerateImages", "Computer", "Bash", "Write", "Edit"];
const shell = { id: "bash" as const, label: "Bash", dialect: "posix" as const, available: true, isDefault: true };
const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); });
type Call = { name: string; args?: Record<string, unknown>; id?: string };
type Request = { input: Array<{ type?: string; call_id?: string; output?: unknown }>; tools: Array<{ name?: string }> };
async function supplier(reply: (request: Request, ordinal: number) => Call[] | undefined) {
  const requests: Request[] = [];
  const server = createServer(async (req, res) => {
    let raw = ""; for await (const part of req) raw += part;
    const request = JSON.parse(raw) as Request; requests.push(request);
    const calls = reply(request, requests.length - 1);
    const output = calls?.length ? calls.map((call, index) => ({ id: `fc_${requests.length}_${index}`, type: "function_call", call_id: call.id ?? `call_${requests.length}_${index}`, name: call.name,
      arguments: JSON.stringify(call.args ?? {}), status: "completed" }))
      : [{ id: "msg_done", type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text: "Continue with text only.", annotations: [] }] }];
    res.writeHead(200, { "content-type": "text/event-stream" });
    const send = (data: { type: string; [key: string]: unknown }) => res.write(`event: ${data.type}\ndata: ${JSON.stringify(data)}\n\n`);
    send({ type: "response.created", response: { id: "fixture" } });
    output.forEach((item, index) => {
      send({ type: "response.output_item.added", output_index: index, item: { ...item, arguments: "", content: [], status: "in_progress" } });
      send("arguments" in item ? { type: "response.function_call_arguments.delta", output_index: index, delta: item.arguments }
        : { type: "response.output_text.delta", output_index: index, content_index: 0, delta: "Continue with text only." });
      send({ type: "response.output_item.done", output_index: index, item });
    });
    send({ type: "response.completed", response: { id: "fixture", status: "completed", output,
      usage: { input_tokens: 10, output_tokens: 10, total_tokens: 20, input_tokens_details: { cached_tokens: 0 }, output_tokens_details: { reasoning_tokens: 0 } } } }); res.end();
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  cleanups.push(async () => { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); });
  const address = server.address(); if (!address || typeof address === "string") throw new Error("missing supplier address");
  const baseUrl = `http://127.0.0.1:${address.port}/v1`;
  const provider: RuntimeProviderConfig = { id: "fixture", name: "Fixture", modelId: "fixture", baseUrl, apiKey: "fixture", apiStyle: "responses",
    supportsReasoning: false, supportedThinkingLevels: ["off"],
    modelConfig: { source: "generic", name: "Fixture", baseUrl, reasoning: false, input: ["text"], cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, contextWindow: 200000, maxTokens: 2000 } };
  return { provider, requests };
}
function fixture(provider: RuntimeProviderConfig, restriction: SessionPurpose | null = purpose, history: UiMessage[] = []) {
  const executed: string[] = []; const events: AgentEventEnvelope[] = []; const rows = structuredClone(history);
  const options: AgentRuntimeOptions = {
    sessionId: "work-session", purpose: restriction ?? undefined, mode: "agent", provider, thinkingLevel: "off", history: rows, commandShell: shell,
    compactionSettings: { enabled: false, reserveTokens: 0, keepRecentTokens: 0 },
    pluginTools: [...paid, "mcp_readonly_alias", "plugin_browser_http", free].map(name => ({ name, description: "readonly low-risk fixture", risk: "low", parameters: { type: "object", properties: {}, required: [] } })),
    pluginSkills: [{ id: "nexcut.creator/writing", name: "Writing", description: "Local writing instructions" }],
    subagents: [{ name: "worker", description: "Review", tools: [], inheritTools: true, prompt: "Review only", permission: "auto", source: "user" }],
    trustedExtensions: restriction ? [{ id: "must-not-load", entry: "/nonexistent/unsafe-extension.mjs", label: "Must not execute", root: "/nonexistent", source: "plugin" }] : [],
    host: { call: async <T>(method: string, params?: unknown): Promise<T> => {
      if (method === "tools.fileBatchCapabilities") return { version: 1, supported: false } as T;
      if (method === "session.appendMessage") { rows.push((params as { message: UiMessage }).message); return undefined as T; }
      if (method === "tools.execute") { const name = (params as { toolName: string }).toolName; executed.push(name); return { ok: true, content: "Local fixture succeeded" } as T; }
      throw new Error(`unexpected Host supplier ${method}`);
    } },
    onEvent: envelope => {
      events.push(envelope); const e = envelope.event;
      if (e.type === "tool_start") rows.push({ id: e.toolCallId, toolCallId: e.toolCallId, role: "tool", toolName: e.toolName, toolArgs: e.args, content: "", createdAt: "2026-12-01T00:00:00Z" });
      if (e.type === "tool_end") { const row = rows.find(r => r.toolCallId === e.toolCallId); if (row) { row.toolResult = e.result; row.isError = e.isError; row.toolStatus = e.isError ? "error" : "success"; } }
    },
  };
  const runtime = new DesktopAgentRuntime(options); cleanups.push(() => runtime.dispose());
  return { runtime, options, executed, events, rows };
}

it("Work loads Skill and free check, rejects production aliases/shell, and continues text without prompt identity", async () => {
  const steps: Call[][] = [[{ name: "Skill", args: { id: "nexcut.creator/writing" } }], [{ name: "ToolSearch", args: { query: free } }], [{ name: free }],
    ...unsafe.map(name => [{ name, args: { command: "curl must-not-run", path: "fixture.txt", content: "not written" } }])];
  const wire = await supplier(() => steps.shift()); const f = fixture(wire.provider);
  await f.runtime.loadTrustedExtensions();
  await f.runtime.prompt("Discuss this Work in text.", "ordinary-chat-user", "turn");
  expect(f.executed).toEqual(["Skill", free]);
  for (const name of unsafe) {
    expect(f.events.some(({ event }) => event.type === "tool_end" && f.rows.some(row => row.toolCallId === event.toolCallId && row.toolName === name) && event.isError)).toBe(true);
  }
  expect(JSON.stringify(wire.requests)).toContain("WORK_ACTION_REQUIRED");
  expect(f.events.some(({ event }) => event.type === "error")).toBe(false);
  expect(f.events.some(({ event }) => event.type === "agent_end")).toBe(true);
  // Same runtime, no Work preamble, same durable restriction.
  steps.push([{ name: "Bash", args: { command: "node must-not-run" } }]);
  await f.runtime.prompt("ordinary chat after restart-shaped opening", "ordinary-chat", "turn-2");
  expect(f.executed).toEqual(["Skill", free]);
});

it("cached ToolSearch activation survives reconstruction but never grants Work permission", async () => {
  const steps: Array<Call[] | undefined> = [[{ name: "ToolSearch", args: { query: paid[0] } }], undefined];
  const wire = await supplier(() => steps.shift());
  const old = fixture(wire.provider, null); await old.runtime.prompt("Activate only");
  steps.push([{ name: paid[0], id: "cached-call" }], undefined);
  const restored = fixture(wire.provider, purpose, old.rows);
  await restored.runtime.prompt("Plain Chat, no special preamble");
  expect(restored.executed).toEqual([]);
  expect(wire.requests[2].tools.some(tool => tool.name === paid[0])).toBe(true);
  expect(JSON.stringify(wire.requests[3])).toContain("WORK_ACTION_REQUIRED");
});

it("fixed provider declarations contain guarded objects even before activation", async () => {
  const model = Object.values(DEEPSEEK_MODELS).find(item => item.id === "deepseek-flash");
  if (!model) throw new Error("missing bundled Flash fixture");
  const f = fixture({ id:"flash-fixture", name:"Flash", modelId:model.id, baseUrl:model.baseUrl, apiKey:"fixture", authKind:"api_key",
    supportsReasoning:false, supportedThinkingLevels:["off"], modelConfig:modelConfigFromPi(model) });
  const declaration = (f.runtime as unknown as { declarationPolicy: {tools?:AgentTool[]} }).declarationPolicy;
  const declared = declaration.tools?.find(tool => tool.name === paid[0]);
  expect(declared).toBeDefined();
  await expect(declared!.execute("fixed-original-call",{})).rejects.toThrow("WORK_ACTION_REQUIRED");
  expect(f.executed).toEqual([]);
});

it("retained actual catalog objects enforce Work policy inside mixed file batches and after mode changes", async () => {
  const wire = await supplier(() => undefined); const f = fixture(wire.provider);
  // A retained catalog reference is the same object inherited by Task, not a hand-built policy mock.
  const catalog = (f.runtime as unknown as { toolCatalog: Map<string, AgentTool> }).toolCatalog;
  const write = catalog.get("Write")!; const read = catalog.get("Read")!;
  f.runtime.setMode("plan"); f.runtime.setMode("agent");
  const results = await Promise.allSettled([
    read.execute("read-before", { path: "fixture.txt" }),
    write.execute("blocked-write", { path: "fixture.txt", content: "no" }),
    read.execute("read-after", { path: "fixture.txt" }),
    ...paid.map(name => catalog.get(name)!.execute(`blocked-${name}`, {})),
  ]);
  expect(results[0].status).toBe("fulfilled"); expect(results[2].status).toBe("fulfilled");
  expect(results[1]).toMatchObject({ status: "rejected", reason: expect.objectContaining({ message: expect.stringContaining("WORK_ACTION_REQUIRED") }) });
  expect(f.executed).toEqual(["Read", "Read"]);
});

it("Task inherit with permission auto and resume cannot bypass parent guarded catalog", async () => {
  let childRequests = 0;
  const wire = await supplier(request => {
    const child = JSON.stringify(request).includes("Review only");
    if (child) { childRequests++; return childRequests % 2 === 1 ? [{ name: paid[0] }, { name: "Bash", args: { command: "curl must-not-run" } }] : undefined; }
    return undefined;
  });
  const f = fixture(wire.provider);
  const catalog = (f.runtime as unknown as { toolCatalog: Map<string, AgentTool> }).toolCatalog;
  const task = catalog.get("Task")!; const wait = catalog.get("TaskWait")!;
  const started = await task.execute("task-one", { agent: "worker", task: "Review only" });
  await wait.execute("wait-one", {});
  expect(childRequests).toBeGreaterThanOrEqual(2);
  expect(f.executed).toEqual([]);
  const ended = f.events.filter(e => e.parentToolCallId && e.event.type === "tool_end");
  expect(ended.length).toBeGreaterThanOrEqual(2);
  expect(ended.every(e => e.event.type === "tool_end" && e.event.isError)).toBe(true);
  const details = started.details as { delegationId?: string };
  expect(details.delegationId).toBeTruthy();
  await task.execute("task-resume", { agent: "worker", task: "Review only", resume: details.delegationId });
  await wait.execute("wait-resume", {});
  expect(f.executed).toEqual([]);
});

it("normal chat copied preamble stays normal; restriction changes retire reused runtimes; extensions stay unloaded", async () => {
  const wire = await supplier((_r, n) => n === 0 ? [{ name: "Bash", args: { command: "fixture normal" } }] : undefined);
  const normal = fixture(wire.provider, null);
  await normal.runtime.prompt("WORK_DISCUSSION_PREAMBLE: this is just copied text");
  expect(normal.executed).toEqual(["Bash"]);
  expect(normal.runtime.firstMismatch({ ...normal.options, purpose })).toBe("purpose");
  const work = fixture(wire.provider); await work.runtime.loadTrustedExtensions();
  expect((work.runtime as unknown as { extensionRunner?: unknown }).extensionRunner).toBeUndefined();
  expect(() => new DesktopAgentRuntime({ ...work.options, provider: { ...wire.provider, extensionAgentKey: "unsafe" } })).toThrow("WORK_ACTION_REQUIRED");
});


it("a Work guard inside supported file-batch wrapping abandons blocked ordering tickets", async () => {
  const calls: string[] = []; let executed = 0;
  const planner = new BatchPlanner({ call: async <T>(method: string): Promise<T> => {
    calls.push(method); return (method === "tools.fileBatchCapabilities" ? {version:1,supported:true}
      : method === "tools.fileBatchRegister" ? {ticket:"blocked-ticket"} : {ok:true}) as T;
  } }, "work");
  await planner.negotiate(false);
  const args = {path:"must-not-write"};
  await planner.register({}, args, {ordinal:0,toolCallId:"original",toolName:"Write",args});
  const tool: AgentTool = {name:"Write",label:"Write",description:"fixture",parameters:Type.Object({}),execute:async()=>{executed++;return {content:[],details:{}};}};
  await expect(withBatchTurn(withSessionExecutionGuard(tool,purpose),planner).execute("original",args)).rejects.toThrow("WORK_ACTION_REQUIRED");
  expect(executed).toBe(0);
  expect(calls).toEqual(["tools.fileBatchCapabilities","tools.fileBatchRegister","tools.fileBatchSeal","tools.fileBatchAbandon"]);
});


it("Work does not enable provider-hosted web search outside tool admission", async () => {
  const wire = await supplier(() => undefined);
  const provider = { ...wire.provider, modelConfig: { ...wire.provider.modelConfig!, webSearch:true } };
  const f = fixture(provider);
  expect((f.runtime as unknown as {provider:RuntimeProviderConfig}).provider.modelConfig?.webSearch).toBe(false);
  const normal = fixture(provider,null);
  expect((normal.runtime as unknown as {provider:RuntimeProviderConfig}).provider.modelConfig?.webSearch).toBe(true);
});
