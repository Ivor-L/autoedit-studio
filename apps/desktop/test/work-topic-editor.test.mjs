import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";
const at = "2026-12-01T00:00:00Z";
const brief = () => ({version:1,recommendationId:"r",batchId:"b",directionId:"default",directionRevision:1,title:"Our topic",angle:"Original angle",audience:"Owners",goal:"",platform:"Douyin",format:"spoken",reason:"Concrete reason",outline:["Evidence first"],missingEvidence:["A real invoice"],sources:[{id:"s",title:"Actual source",platform:"Douyin",sourceUrl:"https://example.invalid/source",summary:"Source evidence",evidence:"text"}],anchor:"My verified experience",createdAt:at});
const reference = () => ({id:"ref",profileId:"default",title:"Original video",body:"Actual evidence",sourceType:"link",sourceUrl:"https://example.invalid/video",breakdownStatus:"ready",breakdown:{oneLiner:"A verified structure",hook:{quote:"Actual",type:"claim",why:"Evidence"},segments:[{start:0,end:10,role:"Evidence",summary:"Show the bill"}],whyViral:{reusable:["Structure"],notReusable:["Account size"]},template:"Show, explain",topics:[{title:"New topic",angle:"Explain cost",why:"Relevant"}],sourceQuality:"text",profileId:"default",profileRevision:1,model:"fixture",createdAt:at}});
async function setup(t) {
 const f=await contentFactorySsr(t);await f.setupProfile();await f.store.ensureFactoryLoaded();
 f.store.resetFactoryForTests({version:1,projects:[{id:"p",accountId:"owner",profileId:"default",title:"Work",topicBrief:brief(),scriptId:"draft",createdAt:at}],scripts:[{id:"draft",title:"Draft",body:"Preserve this user draft",updatedAt:at,projectId:"p"}]});return f;
}
test("topic input is one sentence while structured evidence remains in output",async t=>{
 const f=await setup(t);const {WorkTopicStep}=await f.load("/src/features/content-factory/WorkTopicStep.tsx");const {WorkTopicOutput}=await f.load("/src/features/content-factory/WorkTopicOutput.tsx");
 const p=f.store.currentFactory().projects[0];const html=f.render(createElement(WorkTopicStep,{project:p,inspirations:[reference()]}),"en");
 assert.equal((html.match(/<textarea\b/g)??[]).length,1);assert.match(html,/data-topic-field="title"/);assert.match(html,/data-topic-sentence/);
 for(const key of ["angle","audience","reason","outline","missingEvidence","anchor"])assert.ok(!html.includes(`data-topic-field="${key}"`),key+" is not an input");
 assert.doesNotMatch(html,/<input\b|<select\b|<details\b|<p\b|<small\b|data-topic-source-field|add-work-reference|data-topic-history/);
 const output=f.render(createElement(WorkTopicOutput,{project:p,onInspect(){}}),"en");for(const value of [brief().reason,...brief().missingEvidence,brief().anchor])assert.ok(output.includes(value),value);
});
test("topic edits retain original snapshots, ignore no-op and angle selection never rewrites",async t=>{
 const f=await setup(t);const model=await f.load("/src/features/content-factory/WorkModel.ts");
 model.updateWorkTopic("p",{angle:"Original angle"});assert.equal(f.store.currentFactory().projects[0].topicHistory?.length??0,0,"no-op creates no history");
 const baseline=structuredClone(brief());for(let n=1;n<=25;n++)model.updateWorkTopic("p",{angle:"Changed "+n},baseline);
 let p=f.store.currentFactory().projects[0];assert.equal(p.topicHistory.length,1,"one focus edit keeps its original angle, not every keystroke");assert.equal(p.topicHistory[0].angle,"Original angle");
 const {chooseWorkAngle}=await f.load("/src/features/content-factory/workTopicEditing.ts");chooseWorkAngle("p","Alternative angle");p=f.store.currentFactory().projects[0];assert.equal(p.topicBrief.angle,"Alternative angle");assert.equal(p.topicHistory.at(-1).angle,"Changed 25");assert.equal(p.topicChanged,true);assert.equal(p.startWriting,undefined);assert.equal(p.writeRequest,undefined);assert.equal(f.store.currentFactory().scripts[0].body,"Preserve this user draft");
 baseline.angle="corrupted after edit";assert.equal(p.topicHistory[0].angle,"Original angle");
 const normalized=f.store.normalizeFactory(JSON.parse(JSON.stringify(f.store.currentFactory())));assert.equal(normalized.projects[0].topicHistory[0].angle,"Original angle");
});
test("references require current owned ready evidence, safe links, and never replace the topic",async t=>{
 const f=await setup(t);const edit=await f.load("/src/features/content-factory/workTopicEditing.ts");
 for(const url of ["javascript:alert(1)","file:///private","https://user:secret@example.invalid","bad"] )assert.equal(edit.safeTopicUrl(url),false);
 assert.equal(edit.safeTopicUrl("https://example.invalid/video"),true);assert.equal(edit.safeTopicUrl(""),true);
 const original=structuredClone(f.store.currentFactory());assert.equal(edit.setWorkReference("p","ref",[reference()]),true);let p=f.store.currentFactory().projects[0];assert.deepEqual(p.reference,{inspirationId:"ref",mode:"structure"});assert.deepEqual(p.topicBrief,original.projects[0].topicBrief);
 assert.equal(edit.setWorkReferenceMode("p","close"),true);assert.equal(f.store.currentFactory().projects[0].reference.mode,"close");assert.equal(edit.setWorkReferenceMode("p","invalid"),false);
 for(const value of [{...reference(),breakdownStatus:"failed"},{...reference(),profileId:"foreign"},{...reference(),breakdown:{oops:1}}])assert.equal(edit.setWorkReference("p","ref",[value]),false);
 edit.removeWorkReference("p");assert.equal(f.store.currentFactory().projects[0].reference,undefined);assert.equal(f.store.currentFactory().scripts[0].body,"Preserve this user draft");
 for (const value of [null, {}, {items: []}, [{id:1,title:"bad"}]]) assert.throws(()=>edit.checkedWorkInspirations(value),/Invalid inspiration list/);
 assert.deepEqual(edit.checkedWorkInspirations([reference()]),[reference()]);
 const signature=JSON.stringify(f.store.currentFactory().projects[0].topicBrief);
 assert.equal(edit.applyWorkTopicProposal("p",{angle:"Explicit button result"},signature),true);
 assert.equal(edit.applyWorkTopicProposal("p",{angle:"Late overwrite"},signature),false);
 assert.equal(f.store.currentFactory().projects[0].topicBrief.angle,"Explicit button result");
 const scope=await f.load("/src/features/content-factory/profileScope.ts");scope.setProfileScope("other","default","default");assert.equal(edit.setWorkReference("p","ref",[reference()]),false);
});
