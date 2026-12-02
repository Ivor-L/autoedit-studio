import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

const project = {id:"p",title:"Our topic",topic:"Our topic",createdAt:"now",accountId:"owner",profileId:"default",scriptId:"s"};
const script = {id:"s",title:"Draft",body:"Actual selected script",updatedAt:"now"};

test("Work navigation exposes four stages and maps retained cover/publish state to editing without deleting evidence", async t => {
  const f=await contentFactorySsr(t), model=await f.load("/src/features/content-factory/WorkModel.ts");
  const {WorkStepper}=await f.load("/src/features/content-factory/WorkStepper.tsx");
  const {buildTopicBoard}=await f.load("/src/features/content-factory/topicBoardModel.ts");
  for(const stage of ["cover","publish"]){
    const p={...project,activeStage:stage,recordedVideo:{upload:"clip.mp4",name:"My clip",accountId:"owner"},editSkipped:true,coverSetup:{frame:2,size:"3x4",words:"Existing cover"},publishRecords:[{id:"pub",platform:"抖音",publishedAt:"now"}]};
    const before=JSON.stringify(p);
    assert.equal(model.nextWorkStage(p,script),"edit");
    const html=f.render(createElement(WorkStepper,{project:p,script,active:stage,onChange(){}}),"en");
    assert.equal((html.match(/data-work-stage=/g)||[]).length,4);
    assert.doesNotMatch(html,/data-work-stage="(?:cover|publish)"/);
    assert.match(html,/data-work-stage="edit"[^>]*aria-current="step"/);
    const card=buildTopicBoard({projects:[p],scripts:[script],sources:[]},{accountId:"owner",profileId:"default",defaultProfileId:"default",epoch:1})[0];
    assert.equal(card.column,"done","Hidden stages are not prerequisites after all visible stages complete");
    assert.equal(JSON.stringify(p),before,"Navigation never mutates legacy cover/publication data");
  }
  assert.equal(model.nextWorkStage({...project,presenterStatus:"done",editStatus:"done"},script),"edit");
});

test("Manual source inspector has no redundant Use action; read-only/source evidence remains intact",async t=>{
  const f=await contentFactorySsr(t);await f.setupProfile();
  const {InspirationDetail}=await f.load("/src/features/content-factory/InspirationDetail.tsx");
  const {factoryText}=await f.load("/src/features/content-factory/text.ts");
  for(const language of ["en","zh-CN"]){
    const html=f.render(createElement(InspirationDetail,{item:{id:"idea",title:"My topic",body:"Original content retained",sourceType:"text",profileId:"default"},tx:factoryText(language),hasProject:false,onBack(){},onUse(){}}),language);
    assert.doesNotMatch(html,/data-action="use-idea"/);
    assert.match(html,/Original content retained/);assert.match(html,/data-action="idea-back"/);
  }
});
