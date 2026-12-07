import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { register } from "node:module";
import test from "node:test";
const here = dirname(fileURLToPath(import.meta.url));
register(pathToFileURL(join(here, "helpers/ts-import-hooks.mjs")));
const { reconcileWorkSessions, authoritativePurpose, bundledScriptChecker, assertWorkDispatch } = await import("../electron/main/runtime/work-session-policy.ts");
const purpose = "nexcut-work-discussion";
const scratch = process.env.PI_SCRATCH_DIR ?? tmpdir();
async function fixture(t) {
  const dataDir = await mkdtemp(join(scratch,"p18-main-")); t.after(() => rm(dataDir,{recursive:true,force:true}));
  const sessions = new Map([["owned",{id:"owned",projectPath:"/workspace/a"}],["normal",{id:"normal",projectPath:"/workspace/a"}]]);
  const mutations = [];
  const host = { async call(method,params) {
    if (method === "session.get") return {session:sessions.get(params.id)};
    if (method === "session.restrictWorkDiscussion") { mutations.push(params.id); sessions.get(params.id).purpose = purpose; return {purpose}; }
    throw new Error("Unexpected Host boundary: "+method);
  } };
  const document = {version:1,projects:[{id:"work",agentSessions:[{sessionId:"owned",workspacePath:"/workspace/a/",accountId:"account"}]}]};
  const save = async value => writeFile(join(dataDir,"nexcut-content-factory.json"),typeof value === "string" ? value : JSON.stringify(value));
  await save(document);
  return {dataDir,sessions,mutations,host,document,save,accountId:async()=>"account"};
}
test("legacy Work ordinary Chat/restart reconciliation upgrades only validated owned bindings before launch", async t => {
  const f = await fixture(t);
  await reconcileWorkSessions({...f,sessionId:"owned"});
  assert.deepEqual(f.mutations,["owned"]);
  assert.equal(await authoritativePurpose(f.host,"owned"),purpose);
  assert.equal(await authoritativePurpose(f.host,"normal"),undefined);
  // A cold startup upgrades all validated legacy bindings before any launch.
  f.sessions.get("owned").purpose = undefined;
  await reconcileWorkSessions(f);
  assert.equal(f.sessions.get("owned").purpose,purpose);
  await assert.rejects(authoritativePurpose(f.host,"missing"),/authority unavailable/);
});
test("factory corruption/read errors fail closed rather than admitting a bound session", async t => {
  const f = await fixture(t);
  for (const value of ["{broken",{version:1,projects:{}},{version:1,projects:[{id:"work",agentSessions:"bad"}]},{version:1,projects:[{id:"work",agentSessions:[{sessionId:"owned"}]}]}]) {
    await f.save(value); await assert.rejects(reconcileWorkSessions({...f,sessionId:"owned"}));
  }
  await rm(join(f.dataDir,"nexcut-content-factory.json"));
  await writeFile(join(f.dataDir,"nexcut-content-factory.json"),"x".repeat(8*1024*1024+1));
  await assert.rejects(reconcileWorkSessions({...f,sessionId:"owned"}));
  assert.deepEqual(f.mutations,[]);
});
test("foreign account, stale id, remote and changed workspace never upgrade or fall through admission", async t => {
  const f = await fixture(t);
  await assert.rejects(reconcileWorkSessions({...f,accountId:async()=>"other",sessionId:"owned"}),/another account/);
  for (const patch of [{id:"stale"},{source:"remote"},{remoteWorkspace:{}},{projectPath:"/workspace/b"},{scheduledRun:true},{worktree:{}},{source:"pi-native"}]) {
    f.sessions.set("owned",{id:"owned",projectPath:"/workspace/a",...patch});
    await assert.rejects(reconcileWorkSessions({...f,sessionId:"owned"}),/stale or foreign/);
  }
  assert.deepEqual(f.mutations,[]);
});
test("only exact bundled free checker provenance passes Work final dispatch; normal sessions unchanged", () => {
  const tool = {fullName:"plugin_nexcut_creator_nexcut_script_check",name:"nexcut_script_check",pluginId:"nexcut.creator"};
  const path = fileURLToPath(new URL("../resources/plugins/nexcut.creator",import.meta.url));
  const loaded = [{manifest:{id:"nexcut.creator"},path,development:false}];
  assert.equal(bundledScriptChecker(tool,loaded),true);
  assert.equal(bundledScriptChecker({...tool,name:"alias"},loaded),false);
  assert.equal(bundledScriptChecker(tool,[{...loaded[0],development:true}]),false);
  assert.equal(bundledScriptChecker(tool,[{...loaded[0],path:"/installed/nexcut.creator"}]),false);
  assert.doesNotThrow(()=>assertWorkDispatch(purpose,tool.fullName,true));
  for (const name of ["mcp_readonly","plugin_http","plugin_autoedit_studio_autoedit_engine_get_publish","plugin_autoedit_studio_autoedit_engine_add_material"]) assert.throws(()=>assertWorkDispatch(purpose,name,false),/WORK_ACTION_REQUIRED/);
  assert.throws(()=>assertWorkDispatch(purpose,tool.fullName,false),/WORK_ACTION_REQUIRED/);
  assert.doesNotThrow(()=>assertWorkDispatch(undefined,"plugin_http",false));
});
