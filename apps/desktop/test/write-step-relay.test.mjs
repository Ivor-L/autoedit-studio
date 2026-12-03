import assert from "node:assert/strict";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";
test("P4.5 answer steps persist while text cannot complete media production",async t=>{
 const f=await contentFactorySsr(t),{applyWriteAnswer}=await f.load("/src/features/content-factory/writeRun.ts");
 const state={version:1,projects:[{id:"p",scriptId:"s",title:"Work",createdAt:"now",steps:[{stage:"edit",status:"running",summary:"Actual job",at:"before",outputRef:"job"}]}],scripts:[{id:"s",title:"Old",body:"Old",updatedAt:"now"}]};
 const next=applyWriteAnswer(state,"p",{title:"New",script:"Actual text",steps:[{stage:"topic",status:"done",summary:"Returned topic evidence",at:""},{stage:"script",status:"done",summary:"Returned writing evidence",at:""},{stage:"edit",status:"done",summary:"Not a real job",at:""}]},null,{ok:true,issues:[]},"after");
 assert.equal(next.projects[0].steps.find(x=>x.stage==="topic").summary,"Returned topic evidence");
 assert.equal(next.projects[0].steps.find(x=>x.stage==="script").summary,"Returned writing evidence");
 assert.equal(next.projects[0].steps.find(x=>x.stage==="edit").summary,"Actual job");
});
test("P4.5 running progress clears an answered question",async t=>{
 const f=await contentFactorySsr(t),{applyWriteProgress}=await f.load("/src/features/content-factory/writeProgress.ts");await f.store.ensureFactoryLoaded();f.store.resetFactoryForTests({version:1,projects:[{id:"p",title:"Work",createdAt:"now",writeRequest:{id:"run",requestedAt:"now",durationSeconds:60,platforms:[],status:"waiting",question:"Which example?"}}],scripts:[]});
 assert.equal(applyWriteProgress("p",'```nexcut-progress\n'+JSON.stringify({requestId:"run",step:2,status:"running",summary:"Continuing"})+'\n```'),true);
 assert.equal(f.store.currentFactory().projects[0].writeRequest.question,undefined);
});
