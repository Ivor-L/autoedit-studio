import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { repositoryRoot } from "../../../scripts/e2e/boot.mjs";

// Generic provider fixtures use the development override, not the NexCut gateway.
const priorGatewayEnforcement = process.env.NEXCUT_ENFORCE_GATEWAY;
test.before(() => {
  process.env.NEXCUT_ENFORCE_GATEWAY = "0";
});
test.after(() => {
  if (priorGatewayEnforcement === undefined) delete process.env.NEXCUT_ENFORCE_GATEWAY;
  else process.env.NEXCUT_ENFORCE_GATEWAY = priorGatewayEnforcement;
});

const root = repositoryRoot();
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");

test("session launch sends Fast mode only for a model the user allowed it on (ADR 0334)", async () => {
  const temp = await mkdtemp(join(root, "apps/desktop/.fast-mode-launch-test-"));
  const priorHome = process.env.HOME;
  process.env.HOME = temp;
  try {
    const bundle = join(temp, "session-launch.mjs");
    await build({
      entryPoints: [join(root, "apps/desktop/electron/main/runtime/session-launch.ts")],
      outfile: bundle,
      bundle: true,
      platform: "node",
      format: "esm",
      packages: "external",
      nodePaths: [join(root, "apps/desktop/node_modules")],
    });
    const { createSessionLaunchRuntime } = await import(pathToFileURL(bundle).href);
    const provider = {
      id: "openai-provider",
      name: "OpenAI",
      authKind: "none",
      apiStyle: "responses",
      baseUrl: "http://127.0.0.1:11434/v1",
      enabled: true,
      defaultModelId: "allowed-model",
      models: [],
    };
    const allowed = new Set(["allowed-model"]);
    let hostPurpose;
    const order = [];
    const host = {
      isAvailable: () => true,
      async call(method) {
        if (method === "session.get") return { session: { id: "session-fixture", projectPath: temp, ...(hostPurpose ? { purpose: hostPurpose } : {}) } };
        if (method === "session.restrictWorkDiscussion") { order.push("restriction"); hostPurpose = "nexcut-work-discussion"; return {purpose:hostPurpose}; }
        if (method === "commandShells.list") {
          const shell = { id: "bash", label: "Bash", dialect: "posix", available: true, isDefault: true };
          return { configuredId: "bash", effective: shell, fallback: false, choices: [shell] };
        }
        if (method === "providers.list") { order.push("providers"); return { providers: [provider] }; }
        if (method === "providers.getSecret") return { value: "" };
        if (method === "skills.disabledBuiltins") return { disabled: [] };
        if (method === "skills.active") return { skills: [] };
        if (method === "mcp.active") return { servers: [] };
        if (method === "agents.active") return { subagents: [] };
        if (method === "agents.disabledBuiltins") return { disabled: [] };
        throw new Error("Unexpected fixture Host method: " + method);
      },
    };
    const launchRuntime = createSessionLaunchRuntime({
      runtimeState: { host, sidecar: { setVendorAuthBindings() {} }, agentHostBridge: null },
      logger: { app() {} },
      userMcp: { setRecords() {}, async toolsForProject() { return []; } },
      plugins: { getTools: () => [], getSkills: () => [], listLoaded: () => [], getAgentExtensions: () => [] },
      sessionProjects: new Map(),
      dataDir: temp,
      workAccountId: async () => "owned-account",
      vendorOAuth: { async bindingFor() { return undefined; } },
      modelsDevCatalog: { async ensureLoaded() {}, configureAccount() {}, findModel() { return undefined; } },
      getWorkspacePath: () => null,
      pluginActiveInProject: () => true,
      bindingForModel: (_provider, modelId) => ({
        id: modelId,
        contextWindow: 128_000,
        maxTokens: 8_192,
        thinkingLevels: [],
        defaultThinkingLevel: null,
        ...(allowed.has(modelId) ? { fastModeAllowed: true } : {}),
      }),
      effectiveSubagentModelConfig: () => ({ modelConfig: undefined, capabilities: {} }),
      normalizeThinkingLevel: () => "off",
    });
    const launch = async (modelId, fastMode) => {
      const { sidecarParams } = await launchRuntime.resolveAgentRuntimeLaunch(
        "session-fixture",
        { providerId: provider.id, modelId, ...(fastMode === undefined ? {} : { fastMode }) },
        { defaultProviderId: provider.id, defaultModelId: modelId, defaultMode: "agent" },
      );
      return sidecarParams.fastMode;
    };

    assert.equal(await launch("allowed-model", true), true);
    assert.equal(await launch("allowed-model", false), false);
    assert.equal(await launch("allowed-model", undefined), false);
    assert.equal(await launch("other-model", true), false);
    await writeFile(join(temp,"nexcut-content-factory.json"),JSON.stringify({version:1,projects:[{id:"work",agentSessions:[{accountId:"owned-account",sessionId:"session-fixture",workspacePath:temp}]}]}));
    order.length = 0;
    const work = await launchRuntime.resolveAgentRuntimeLaunch("session-fixture",{providerId:provider.id,modelId:"allowed-model"},{defaultMode:"agent"});
    assert.equal(work.sidecarParams.purpose,"nexcut-work-discussion");
    assert.deepEqual(work.sidecarParams.trustedExtensions,[]);
    assert.equal(order[0],"restriction");
    await writeFile(join(temp,"nexcut-content-factory.json"),"{corrupt");
    await assert.rejects(launchRuntime.resolveAgentRuntimeLaunch("session-fixture",{},{defaultMode:"agent"}));
  } finally {
    process.env.HOME = priorHome;
    await rm(temp, { recursive: true, force: true });
  }
});
