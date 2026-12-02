import assert from "node:assert/strict";
import test from "node:test";
import {contentFactorySsr} from "./helpers/content-factory-ssr.mjs";
const stages=["topic","script","flow","tone","packaging","check"];
const data={requestId:"write-current",title:"Actual title",titles:["One","Two","Three","Four","Five"],script:"A complete generated body that must survive valid writing metadata.",steps:stages.map(stage=>({stage,status:"done",summary:"Actual "+stage+" work"}))};
const message=value=>({id:"reply",role:"assistant",status:"complete",content:"```nexcut-script\n"+JSON.stringify(value)+"\n```"});
test("Completed writing subphases cannot reject the usable body or claim media completion",async t=>{
 const f=await contentFactorySsr(t),m=await f.load("/src/features/content-factory/projectAgent.ts");
 const parsed=m.parseProjectAgentRevision(message(data),"session",false);assert.ok(parsed,"Real observed six writing phases must not reject whole draft");
 assert.equal(parsed.script,data.script);assert.deepEqual(parsed.steps.map(s=>s.stage),["topic","script"]);
 for(const bad of [[...data.steps,{stage:"script",status:"done",summary:"too many"}],[{stage:"invented",status:"done",summary:"Bad"}],[{stage:"flow",status:"done",summary:7}]])assert.equal(m.parseProjectAgentRevision(message({...data,steps:bad}),"session",false),null);
 const {applyWriteAnswer}=await f.load("/src/features/content-factory/writeRun.ts");const next=applyWriteAnswer({version:1,projects:[{id:"p",title:"Work",scriptId:"s",createdAt:"now"}],scripts:[{id:"s",title:"Draft",body:"",updatedAt:"now"}]},"p",parsed,null,{ok:true,issues:[]},"now");
 assert.equal(next.scripts[0].body,data.script);assert.ok(next.projects[0].steps.every(s=>["topic","script"].includes(s.stage)));
});
test("Only an empty failed-format owned draft may recover its existing complete answer without a paid resend",async t=>{
 const f=await contentFactorySsr(t),m=await f.load("/src/features/content-factory/writeRecovery.ts");
 const request={id:data.requestId,status:"failed",buttonOwned:true,formatRetried:true,requestedAt:"2026-12-01",beforeMessageIds:[],replyTo:{sessionId:"session",userMessageId:"user"},durationSeconds:60,platforms:["抖音"]};
 const p={id:"p",title:"Work",scriptId:"s",createdAt:"now",writeRequest:request,steps:[{stage:"script",status:"failed",at:"2026-12-01T12:00:10Z",summary:"Format failed"}]};const rows=[{id:"user",role:"user",content:"button request"},{...message(data),createdAt:"2026-12-01T12:00:00Z"}];
 const result=m.findFailedFormatWriteResult(p,{id:"s",body:""},"session",rows,false);assert.ok(result);assert.equal(result.script,data.script);
 for(const [project,draft,session,messages,running] of [[p,{body:"User edited"},"session",rows,false],[p,{body:""},"foreign",rows,false],[{...p,writeRequest:{...request,formatRetried:false}},{body:""},"session",rows,false],[p,{body:""},"session",[rows[0],{id:"ordinary",role:"user",content:"Different request"},rows[1]],false],[p,{body:""},"session",rows,true],[p,{body:""},"session",[rows[0],{...rows[1],createdAt:"2026-12-01T12:00:11Z"}],false]])assert.equal(m.findFailedFormatWriteResult(project,draft,session,messages,running),undefined);
});
