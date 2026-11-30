import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";
const ACCOUNT = "quiet-edit-account";
const settle = () => new Promise(setImmediate);
async function step(observer) {
  observer.tick();
  for (let i=0; i<40 && observer.pending(); i++) await settle();
  assert.equal(observer.pending(),0);
}
for (const outcome of ["done","failed"]) test(`smart edit ${outcome} updates status without persisting or delivering a notice`, async t => {
  const f=await contentFactorySsr(t),status=await f.load("/src/features/creator/jobStatus.ts"),notices=await f.load("/src/features/creator/jobNotices.ts"),model=await f.load("/src/features/creator/jobObserver.ts");
  await f.store.ensureFactoryLoaded();status.scopeCreatorJobs(ACCOUNT);
  let now=100000,phase="running";const delivered=[],writes=[];
  f.api.saveNexcutFactory=async data=>{writes.push(data)};
  const observer=model.createCreatorJobObserver(ACCOUNT,{now:()=>now,
    read:async(kind,id)=>kind==="edit"?{id,status:phase,error:phase==="failed"?"Retained error detail":null}:{items:[]},
    notify:async n=>delivered.push(n),onError:assert.fail});
  t.after(()=>{observer.stop();status.scopeCreatorJobs(null)});
  for(const target of [{kind:"edit",jobId:"quiet-job"},{kind:"work",projectId:"linked-work"}]) {
    status.rememberCreatorJob(ACCOUNT,{kind:"edit",id:"quiet-job",title:"Owner task",target,initialStatus:"running"});
  }
  for(let i=0;i<3;i++)await step(observer);
  phase=outcome;now+=5000;await step(observer);await step(observer);
  assert.equal(status.getCreatorJobStatus(ACCOUNT,"edit","quiet-job").status,outcome);
  if(outcome==="failed")assert.equal(status.getCreatorJobStatus(ACCOUNT,"edit","quiet-job").data.error,"Retained error detail");
  assert.deepEqual(delivered,[],"no native generated-result notification");
  assert.deepEqual(notices.creatorNotices(ACCOUNT),[],"no persisted unread edit attention");
  assert.deepEqual(writes,[],"status observation does not rewrite user history");
});

test("legacy edit unread notices stay stored but never light edit or factory navigation",async t=>{
 const f=await contentFactorySsr(t),status=await f.load("/src/features/creator/jobStatus.ts"),view=await f.load("/src/features/creator/CreatorNoticeHost.tsx"),notices=await f.load("/src/features/creator/jobNotices.ts");
 const {AutoeditNav}=await f.load("/src/features/autoedit/AutoeditNav.tsx");
 await f.store.ensureFactoryLoaded();status.scopeCreatorJobs(ACCOUNT);t.after(()=>status.scopeCreatorJobs(null));
 for(const [index,target]of [{kind:"edit",jobId:"old-done"},{kind:"work",projectId:"old-work"}].entries())await notices.persistCreatorNotice({id:"old-edit-"+index,accountId:ACCOUNT,kind:"edit",status:index?"failed":"done",title:"Previous result",target,createdAt:"2026-11-28T12:00:00Z"},()=>true);
 let unread;function Probe(){unread=view.useCreatorUnread();return null}f.render(createElement(Probe));
 assert.equal(unread.edit,false);assert.equal(unread.factory,false);assert.equal(unread.notices.length,0);
 assert.equal(notices.creatorNotices(ACCOUNT).length,2,"retain historical records unchanged");
 assert.doesNotMatch(f.render(createElement(AutoeditNav,{page:"chat",onNavigate(){}})),/creator-nav-unread/);
 await notices.persistCreatorNotice({id:"factory-result",accountId:ACCOUNT,kind:"presenter",status:"done",title:"Keep factory notices",target:{kind:"work",projectId:"work"},createdAt:"2026-11-28T12:00:00Z"},()=>true);
 f.render(createElement(Probe));assert.equal(unread.factory,true);assert.equal(unread.edit,false);
 assert.match(f.render(createElement(AutoeditNav,{page:"chat",onNavigate(){}})),/creator-nav-unread/);
});
