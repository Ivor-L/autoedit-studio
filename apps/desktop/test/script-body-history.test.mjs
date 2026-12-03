import assert from "node:assert/strict";
import test from "node:test";
import {createElement} from "react";
import {contentFactorySsr} from "./helpers/content-factory-ssr.mjs";
const draft=()=>({id:"s",projectId:"p",title:"User title",titles:["User title"],body:"My unsaved-looking but persisted original",mode:"own",updatedAt:"2026-12-01"});
const version={title:"Selected AI title",script:"Selected AI body"};
async function setup(t){const f=await contentFactorySsr(t);await f.store.ensureFactoryLoaded();f.store.resetFactoryForTests({version:1,projects:[{id:"p",title:"Work",scriptId:"s",createdAt:"now"}],scripts:[draft()]});return f;}
test("write adoption freezes the selected user body before replacing it, including full history",async t=>{
 const f=await setup(t);const {applyWriteAnswer}=await f.load("/src/features/content-factory/writeRun.ts");const old=f.store.currentFactory();old.scripts[0].versions=Array.from({length:12},(_,i)=>({title:"Older "+i,script:"Older body "+i}));
 const next=applyWriteAnswer(old,"p",version,null,{ok:true,issues:[]},"now");
 assert.equal(next.scripts[0].body,version.script);assert.ok(next.scripts[0].versions.some(v=>v.script===draft().body&&v.title===draft().title),"selected user draft is recoverable");assert.ok(next.scripts[0].versions.some(v=>v.script===version.script));assert.equal(next.scripts[0].versions.length,12);
 const restored=f.store.normalizeFactory(JSON.parse(JSON.stringify(next)));assert.ok(restored.scripts[0].versions.some(v=>v.script===draft().body));assert.equal(old.scripts[0].body,draft().body);
});
test("version selection keeps current text and generic replacement coalesces focus history",async t=>{
 const f=await setup(t);const {selectScriptVersion}=await f.load("/src/features/content-factory/scriptVersionPick.ts");f.store.upsertScript({...draft(),versions:[version]});await selectScriptVersion("s",version);
 assert.ok(f.store.currentFactory().scripts[0].versions.some(v=>v.script===draft().body),"selecting a version cannot lose edited current body");
 const baseline={...f.store.currentFactory().scripts[0]};for(let n=0;n<25;n++)f.store.upsertScript({...f.store.currentFactory().scripts[0],body:"Typed "+n},baseline);
 const stored=f.store.currentFactory().scripts[0];assert.ok(stored.versions.some(v=>v.script===draft().body));assert.equal(stored.versions.filter(v=>v.script===version.script).length,1);assert.equal(stored.versions.some(v=>v.script==="Typed 0"),false,"keystrokes cannot evict original history");
});
test("write-in-progress blocks body input and version switching without locking navigation",async t=>{
 const f=await setup(t);const {ScriptEditor}=await f.load("/src/features/content-factory/ScriptEditor.tsx");const {factoryText}=await f.load("/src/features/content-factory/text.ts");const {selectScriptVersion}=await f.load("/src/features/content-factory/scriptVersionPick.ts");f.store.upsertScript({...draft(),versions:[version]});f.store.patchProject("p",{writeRequest:{id:"running",requestedAt:"now",durationSeconds:60,platforms:["Douyin"],status:"running"}});
 const html=f.render(createElement(ScriptEditor,{draft:f.store.currentFactory().scripts[0],styleNames:[],tx:factoryText("en"),busy:true}),"en");assert.match(html,/<textarea[^>]*class="[^"]*work-script-body[^>]*readOnly=""|<textarea[^>]*readOnly=""[^>]*class="[^"]*work-script-body/);await assert.rejects(selectScriptVersion("s",version),/writing|running/i);assert.equal(f.store.currentFactory().scripts[0].body,draft().body);
 f.store.patchProject("p",{writeRequest:{...f.store.currentFactory().projects[0].writeRequest,status:"failed"}});await selectScriptVersion("s",version);assert.equal(f.store.currentFactory().scripts[0].body,version.script);
});
test("adopting genuine ASR preserves the previous body/provenance; deferred candidate never overwrites",async t=>{
 const f=await setup(t);const {applyRecordedTranscript}=await f.load("/src/features/content-factory/WorkMedia.ts");const source=f.store.currentFactory();source.projects[0].recordedVideo={upload:"assets/uploads/r.mp4",name:"r.mp4",accountId:"owner",transcriptJobId:"job",scriptAtSubmit:draft().body};
 const next=applyRecordedTranscript(source,"p","job","Actual transcribed body","now",{kind:"asr",upload:"assets/uploads/r.mp4",jobId:"job"});assert.equal(next.scripts[0].body,"Actual transcribed body");assert.ok(next.scripts[0].versions.some(v=>v.script===draft().body));
 const edited={...source,scripts:[{...draft(),body:"User changed during ASR"}]};const kept=applyRecordedTranscript(edited,"p","job","Actual transcribed body","now",{kind:"asr",upload:"assets/uploads/r.mp4",jobId:"job"});assert.equal(kept.scripts[0].body,"User changed during ASR");assert.ok(kept.scripts[0].versions.some(v=>v.provenance?.kind==="asr"));
});

test("long existing script recovery survives restart within the factory document limit",async t=>{
 const f=await setup(t);const body="长稿".repeat(15000);f.store.upsertScript({...draft(),body});f.store.upsertScript({...f.store.currentFactory().scripts[0],body:"Replacement"});const restored=f.store.normalizeFactory(JSON.parse(JSON.stringify(f.store.currentFactory())));assert.ok(restored.scripts[0].versions.some(v=>v.script===body),"a valid long original is not discarded on restart");
});

test("a stale focus snapshot from another script never enters current history",async t=>{
 const f=await setup(t);f.store.upsertScript({...draft(),body:"Current replacement"},{...draft(),id:"foreign",body:"Foreign private body"});const versions=f.store.currentFactory().scripts[0].versions;assert.ok(versions.some(v=>v.script===draft().body));assert.ok(!versions.some(v=>v.script==="Foreign private body"));
});

test("legacy text without a title remains recoverable after normalization",async t=>{
 const f=await setup(t);const legacy={...draft(),title:undefined};f.store.resetFactoryForTests({version:1,projects:f.store.currentFactory().projects,scripts:[legacy]});f.store.upsertScript({...legacy,body:"New body"});const restored=f.store.normalizeFactory(JSON.parse(JSON.stringify(f.store.currentFactory())));assert.ok(restored.scripts[0].versions.some(v=>v.script===draft().body&&v.title===""));
});
