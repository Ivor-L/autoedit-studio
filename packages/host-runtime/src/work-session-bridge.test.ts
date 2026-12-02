import { afterEach, expect, it } from "vitest";
import { AgentSidecar, type SidecarHostLink } from "./agent-sidecar.js";
const source = `const rl=require('node:readline').createInterface({input:process.stdin});
const pending=new Map();rl.on('line',line=>{const m=JSON.parse(line);
if(m.method==='probe'){pending.set('r'+m.id,m.id);console.log(JSON.stringify({id:'r'+m.id,method:'host.proxy',params:m.params}));}
else if(pending.has(m.id)){console.log(JSON.stringify({...m,id:pending.get(m.id)}));pending.delete(m.id);}});`;
const sidecars: AgentSidecar[] = [];
afterEach(async()=>{await Promise.all(sidecars.splice(0).map(s=>s.dispose()));});
it("Host-local reverse RPC denies unreviewed Work tools, allows Skill, and does not trust request purpose", async()=>{
  const sidecar = new AgentSidecar({launch:{command:process.execPath,args:["-e",source]},onStderr:()=>{}});sidecars.push(sidecar);
  const calls:string[]=[]; let purpose:unknown="nexcut-work-discussion";
  const host:SidecarHostLink={call:async<T>(method:string):Promise<T>=>{
    if(method!=="session.get") throw new Error("unexpected Host method "+method);
    return {session:{id:"work",purpose}} as T;
  },onNotification:()=>()=>{},onExit:()=>()=>{}};
  sidecar.setHost(host);
  for(const name of ["Skill","BrowserPreview","PluginScaffold"]) sidecar.setLocalTool(name,async()=>{calls.push(name);return {ok:true,content:"fixture"};});
  const execute=(name:string)=>sidecar.call<{ok:boolean;toolCallId?:string;errorCode?:string}>("probe",{method:"tools.execute",params:{sessionId:"work",toolCallId:"original",toolName:name,mode:"agent",purpose:null,args:{}}});
  expect((await execute("Skill")).ok).toBe(true);
  for(const name of ["BrowserPreview","PluginScaffold"]){expect(await execute(name)).toMatchObject({ok:false,toolCallId:"original",errorCode:"WORK_ACTION_REQUIRED"});}
  expect(calls).toEqual(["Skill"]);
  purpose="unknown";await expect(execute("Skill")).rejects.toThrow("SESSION_POLICY_INVALID");
  purpose=undefined;expect((await execute("BrowserPreview")).ok).toBe(true);
  expect(calls).toEqual(["Skill","BrowserPreview"]);
  await expect(sidecar.call("probe",{method:"session.restrictWorkDiscussion",params:{id:"work"}})).rejects.toMatchObject({code:-32601});
});
