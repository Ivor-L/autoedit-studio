import assert from "node:assert/strict";
import {createElement} from "react";
import test from "node:test";
import {contentFactorySsr} from "./helpers/content-factory-ssr.mjs";
const dimensions=["identity","style","audience","platforms","preferences","memory"];
const portrait=()=>({version:1,...Object.fromEntries(dimensions.map(key=>[key,[{title:key,paragraphs:[{text:"Actual "+key+" result",source:"inferred",evidenceRefs:[]}]}]]))});
test("Profile detail shows only animated generation or the result, never internal stages/config/query",async t=>{
 const f=await contentFactorySsr(t);await f.setupProfile();
 const {baselineProfile}=await f.load("/src/features/content-factory/profiles.ts");
 const {ProfileDetail}=await f.load("/src/features/content-factory/ProfileDetail.tsx");
 const base={...baselineProfile("Creator","PRIVATE INPUT DIRECTION"),id:"default",revision:1,createdAt:"now",updatedAt:"now",portrait:portrait(),creativePreferences:"PRIVATE ORIGINAL PREFERENCES"};
 for(const language of ["en","zh-CN"]){
  for(const status of ["queued","processing"]){
   const html=f.render(createElement(ProfileDetail,{profile:{...base,generation:{status,jobId:"job"}},onClose(){},onEdit(){},onSwitch(){}}),language);
   assert.match(html,/data-profile-generation-loading/);assert.match(html,/cf-profile-generation-spinner/);assert.match(html,/role="status"/);
   assert.doesNotMatch(html,/data-profile-dimension|data-profile-original-inputs|cf-profile-generation-stages|refresh-profile-generation|adopt-homepage-style|regenerate-profile|PRIVATE ORIGINAL/);
  }
  const html=f.render(createElement(ProfileDetail,{profile:{...base,generation:{status:"completed",jobId:"job"}},onClose(){},onEdit(){},onSwitch(){}}),language);
  for(const key of dimensions)assert.ok(html.includes("Actual "+key+" result"));
  assert.doesNotMatch(html,/data-profile-generation-loading|data-profile-original-inputs|cf-profile-generation-stages|refresh-profile-generation|adopt-homepage-style|PRIVATE ORIGINAL/);
 }
});
test("Failure is actionable, completed card quiet, missing legacy result never starts paid work on render",async t=>{
 const f=await contentFactorySsr(t);await f.setupProfile();
 const {baselineProfile}=await f.load("/src/features/content-factory/profiles.ts");
 const {ProfileGenerationPanel}=await f.load("/src/features/content-factory/ProfileGenerationPanel.tsx");
 const base={...baselineProfile("Creator","Direction"),id:"default",revision:1,createdAt:"now",updatedAt:"now"};
 for(const status of ["failed","credits","cancelled"]){
  const html=f.render(createElement(ProfileGenerationPanel,{profile:{...base,generation:{status,error:"Visible recovery reason"}}}));
  assert.match(html,/retry-profile-generation/);assert.match(html,/Visible recovery reason/);assert.doesNotMatch(html,/cf-profile-generation-spinner|cf-profile-generation-stages|refresh-profile-generation/);
 }
 assert.equal(f.render(createElement(ProfileGenerationPanel,{profile:{...base,portrait:portrait(),generation:{status:"completed"}},compact:true})),"");
 const empty=f.render(createElement(ProfileGenerationPanel,{profile:base}),"en");
 assert.match(empty,/No profile result yet/);assert.match(empty,/regenerate-profile/);assert.doesNotMatch(empty,/refresh-profile-generation|adopt-homepage-style/);
});

test("Legacy generated results retain sourced editing and protected deletion without original configuration",async t=>{
 const f=await contentFactorySsr(t);await f.setupProfile();
 const {baselineProfile}=await f.load("/src/features/content-factory/profiles.ts");
 const {ProfileDetail}=await f.load("/src/features/content-factory/ProfileDetail.tsx");
 const base={...baselineProfile("Legacy","PRIVATE DIRECTION"),id:"legacy",revision:1,createdAt:"now",updatedAt:"now",creativePreferences:"PRIVATE PREFERENCES",generation:{status:"completed"},sources:{keywords:["PRIVATE DISCOVERY"],creators:[],platforms:[],transcriptionMode:"local"}};
 base.positioning.identity={text:"Generated identity",source:"inferred"};base.positioning.pillars=["Generated pillar"];
 base.generatedFields={"positioning.pillars":[{text:"Generated pillar",source:"inferred"}]};
 for(const language of ["en","zh-CN"]){
  for(const generation of [base.generation,undefined]){
  const html=f.render(createElement(ProfileDetail,{profile:{...base,generation},onClose(){},onEdit(){},onSwitch(){}}),language);
  assert.match(html,/data-profile-legacy-result/);assert.match(html,/Generated identity/);assert.match(html,/Generated pillar/);
  assert.match(html,/edit-generated-field/);assert.match(html,/autoedit-act danger/);
  assert.doesNotMatch(html,/PRIVATE|data-profile-original-inputs|refresh-profile-generation|regenerate-profile|adopt-homepage-style/);
  const defaultHtml=f.render(createElement(ProfileDetail,{profile:{...base,id:"default"},onClose(){},onEdit(){},onSwitch(){}}),language);
  assert.doesNotMatch(defaultHtml,/autoedit-act danger/);
  }
 }
});
