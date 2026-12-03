import assert from "node:assert/strict";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";
test("P4.7 titles compatibility uses XHS three plus first Douyin regardless of platform order",async t=>{
 const f=await contentFactorySsr(t),{applyWriteAnswer}=await f.load("/src/features/content-factory/writeRun.ts");
 const state={version:1,projects:[{id:"p",scriptId:"s",title:"Work",createdAt:"now"}],scripts:[{id:"s",title:"Old",body:"Old",updatedAt:"now"}]};
 const x={platform:"小红书",titles:["X1","X2","X3","X4"],covers:[],openings:[]},d={platform:"抖音",titles:["D1","D2"],covers:[],openings:[]};
 for(const platforms of [[d,x],[x,d]]){
  const result=applyWriteAnswer(state,"p",{title:"Primary",titles:["Legacy1","Legacy2"],script:"Body"},{platforms},{ok:true,issues:[]},"now");
  assert.deepEqual(result.scripts[0].titles,["X1","X2","X3","D1"]);
  assert.deepEqual(result.scripts[0].versions.find(version=>version.script==="Body").titles,["X1","X2","X3","D1"]);
 }
 const short=applyWriteAnswer(state,"p",{title:"Primary",script:"Body"},{platforms:[{...x,titles:["X1"]},d]},{ok:true,issues:[]},"now");assert.deepEqual(short.scripts[0].titles,["X1","D1"]);
 const legacy=applyWriteAnswer(state,"p",{title:"Primary",titles:["Legacy"],script:"Body"},null,{ok:true,issues:[]},"now");assert.deepEqual(legacy.scripts[0].titles,["Legacy"]);
});
