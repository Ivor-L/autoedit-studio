import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { IPC, type Result } from "@pi-desktop/shared";
import { baselineProfile } from "../src/features/content-factory/profiles";
import { WorkPresenterStep } from "../src/features/content-factory/WorkPresenterStep";
import { factoryText } from "../src/features/content-factory/text";
import { currentFactory, ensureFactoryLoaded, patchProject, resetFactoryForTests, useFactory } from "../src/features/content-factory/store";
import { DEFAULT_EDIT_CHOICES } from "../src/features/autoedit/EditOptions";
import "../src/styles/tokens.css";
import "../src/styles/base.css";
import "../src/styles/ui-kit.css";
import "../src/styles/settings.css";
import "../src/features/content-factory/content-factory.css";
import "../src/features/content-factory/work-workspace.css";

const check: (value: unknown, message: string) => asserts value = (value, message) => { if (!value) throw Error(message); };
const wait = async (predicate: () => unknown, message: string) => {
  const end = performance.now() + 6000;
  while (!predicate()) { if (performance.now() > end) throw Error("Timed out: " + message); await new Promise(resolve => setTimeout(resolve, 10)); }
};
const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
const node = <T extends Element = HTMLElement,>(selector: string) => { const element = document.querySelector<T>(selector); check(element, "Missing " + selector); return element; };
const click = async (selector: string) => { const element = node<HTMLButtonElement>(selector); check(!element.disabled, "Disabled " + selector); element.click(); await frame(); };
const media = "data:video/webm;base64,GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAALdEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHWTbuMU6uEElTDZ1OsggEyTbuMU6uEHFO7a1OsggLH7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsCrXsYMPQkBNgIxMYXZmNjMuMS4xMDBXQYxMYXZmNjMuMS4xMDBEiYhAeQAAAAAAABZUrmvXrgEAAAAAAABO14EBc8WI8W/PXuSnEoOcgQAitZyDdW5kiIEAhoVWX1ZQOIOBASPjg4QCYloA4JCwgRC6gRCagQJVsIRVuYEBVe6BAOwBAAAAAAAAAgAAElTDZ/pzc59jwIBnyJlFo4dFTkNPREVSRIeMTGF2ZjYzLjEuMTAwc3PVY8CLY8WI8W/PXuSnEoNnyKBFo4dFTkNPREVSRIeTTGF2YzYzLjEuMTAwIGxpYnZweGfIoUWjiERVUkFUSU9ORIeTMDA6MDA6MDAuNDAwMDAwMDAwAB9DtnVBEOeBAKO8gQAAgLACAJ0BKhAAEAAARwiFhYiFhIgCAgJ1qgP4Agz9KAD+/00S//xYV/FhX8WFf/FhX/z8zu3F/OYAo5WBACgAsQEABRCsABgAGFgv9AAIAACjlYEAUACxAQAFEKwAGAAYWC/0AAgAAKOVgQB4ALEBAAUQrAAYABhYL/QACAAAo5WBAKAAsQEABRCsABgAGFgv9AAIAACjlYEAyACxAQAFEKwAGAAYWC/0AAgAAKOVgQDwALEBAAUQrAAYABhYL/QACAAAo5WBARgAsQEABRAQFGAAYWC/0AAgAACjlYEBQACxAQAFEKwAGAAYWC/0AAgAAKOVgQFoALEBAAUQrAAYABhYL/QACAAAHFO7a5G7j7OBALeK94EB8YIBsfCBAw==";
const image = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="48" height="64"><rect fill="skyblue" width="48" height="64"/><circle cx="24" cy="24" r="15" fill="navy"/></svg>');
const avatars = Array.from({length: 9}, (_, index) => ({id: "avatar-" + (index + 1), name: "Presenter " + (index + 1), sourceType: index === 1 ? "VIDEO" : "IMAGE", ...(index === 1 ? {videoUrl:media} : index === 2 ? {avatar:image} : {imageUrl:image, ...(index === 0 ? {videoUrl:media} : {})}), ...(index === 8 ? {} : {voiceUrl:"https://fixture.invalid/voice"})}));
const calls: {path: string; body?: string; method?: string}[] = [], unexpected: string[] = [];
let owner: string | null = "owner", workId = "work", visible = true, avatarFailure = false, uploadFailure = false, paidFailure = false;
let holdUpload = false, releaseUpload: (() => void) | undefined;
let insufficientQuote=false;
const uploadNames: string[] = [], paidInputs: {avatarId:string; idempotencyKey:string}[] = [];
const reply = (body: unknown, status = 200) => ({status, body:JSON.stringify(body), contentType:"application/json"});
async function invoke(channel: string, ...args: unknown[]): Promise<unknown> {
  if (channel === IPC.invoke.nexcutFactoryLoad) return null;
  if (channel === IPC.invoke.nexcutFactorySave || channel === IPC.invoke.nexcutEngineCancel) return undefined;
  if (channel === IPC.invoke.nexcutAccountStatus) return {loggedIn:!!owner, ...(owner ? {user:{id:owner}} : {})};
  if (channel === IPC.invoke.nexcutEngineUploadBegin) { const request=args[0] as {path:string}; uploadNames.push(new URL(request.path,"http://fixture").searchParams.get("name")!); return undefined; }
  if (channel === IPC.invoke.nexcutEngineUploadChunk) return undefined;
  if (channel === IPC.invoke.nexcutEngineUploadCommit) {
    if (holdUpload) await new Promise<void>(resolve => { releaseUpload = resolve; });
    return uploadFailure ? reply({error:"Controlled upload failure"},503) : reply({upload:"recording-"+uploadNames.length+".webm"});
  }
  if (channel !== IPC.invoke.nexcutEngineRequest) { unexpected.push(channel); throw Error("Unexpected IPC: "+channel); }
  const request=args[0] as {path:string; body?:string; method:string}; calls.push(request);
  const path = new URL(request.path,"http://fixture").pathname;
  if (path === "/api/cloud/content/profiles") return reply({ok:true,data:{profiles:[{...baselineProfile("Owner", "Useful facts"),id:"profile",revision:1,createdAt:"2026-12-01",updatedAt:"2026-12-01"}],defaultProfileId:"profile"}});
  if (path === "/api/cloud/content/avatars") return avatarFailure ? reply({ok:false,error:{message:"Controlled avatar failure"}},503) : reply({ok:true,data:{items:avatars}});
  if (path.endsWith("/quote")) {
    if (path === "/api/recordings/quote") return reply({upload:project().recordedVideo?.upload,execution:"cloud",durationSeconds:0.4,maxDurationSeconds:300,credits:3,sufficient:true});
    return reply({totalCredits:17,estimateOnly:true,sufficient:!insufficientQuote});
  }
  if (path === "/api/cloud/content/presenter/jobs" && request.method === "POST") {
    paidInputs.push(JSON.parse(request.body!));
    return paidFailure ? reply({ok:false,error:{message:"Controlled presenter failure"}},503) : reply({ok:true,data:{jobId:"presenter-job",jobIds:["presenter-job"],segmentCount:1}});
  }
  unexpected.push(request.path); throw Error("Unexpected HTTP: "+request.path);
}
// Only external preload/engine replies are controlled. Component, picker, quote hooks,
// uploadWorkRecording, local video metadata, store and transcription card remain real.
window.piDesktop = {platform:"darwin",channels:IPC,engineBridge:true,engineMediaOrigin:"work-presenter-media://fixture",on:()=>()=>{}, invoke: async <T,>(channel:string,...args:unknown[]):Promise<Result<T>> => ({ok:true,data:await invoke(channel,...args) as T})};
window.fetch = async () => { unexpected.push("fetch"); throw Error("No real network allowed"); };
await ensureFactoryLoaded();
resetFactoryForTests({version:1,projects:[{id:"work",title:"My presenter",createdAt:"2026-12-01",avatarId:"avatar-1",autoEdit:false,scriptId:"script"},{id:"other",title:"Other Work",createdAt:"2026-12-01",autoEdit:false,scriptId:"script"}],scripts:[{id:"script",title:"My script",body:"Actual user script",updatedAt:"2026-12-01"}]});
const i18n=createInstance(); await i18n.init({lng:"en",resources:{en:{translation:{}},"zh-CN":{translation:{}}}});
const root=createRoot(document.getElementById("root")!);
function Fixture() { const {state}=useFactory(); return visible ? <main style={{padding:20,maxWidth:1100,margin:"auto"}}><WorkPresenterStep project={state.projects.find(item=>item.id===workId)!} script={state.scripts[0]} choices={{...DEFAULT_EDIT_CHOICES,preset:"clean"}} tx={factoryText(i18n.language)} /></main> : null; }
const render=()=>flushSync(()=>root.render(<I18nextProvider i18n={i18n}><Fixture /></I18nextProvider>));
const project=()=>currentFactory().projects.find(item=>item.id===workId)!;
const patch=async (input:Parameters<typeof patchProject>[1])=>{flushSync(()=>patchProject(workId,input));await frame();};
render();
const cards=()=>document.querySelectorAll('.work-input-panel [role="radiogroup"][aria-label="Choose avatar"] [role="radio"]');
const input=()=>node<HTMLInputElement>('input[type="file"]');
function videoFile(name="my-recording.webm") { const bytes=Uint8Array.from(atob(media.split(",")[1]),value=>value.charCodeAt(0)); return new File([bytes],name,{type:"video/webm"}); }
async function select(file:File) { const transfer=new DataTransfer(); transfer.items.add(file); input().files=transfer.files; input().dispatchEvent(new Event("change",{bubbles:true})); await frame(); }
async function drop(files:File[]) { const transfer=new DataTransfer();files.forEach(file=>transfer.items.add(file));node('.work-recording-drop').dispatchEvent(new DragEvent("drop",{bubbles:true,cancelable:true,dataTransfer:transfer}));await frame(); }
const recorded=async()=>{await click('.work-presenter-mode [role="radio"]:last-child');await wait(()=>!input().disabled,"Signed-in upload enabled");};
const noPaid=()=>check(!paidInputs.length&&!calls.some(call=>call.path === "/api/recordings/transcriptions" || call.path === "/api/jobs"),"Selection/upload/quote never submits paid work");
const probe=async(scenario:string)=>{
  await wait(()=>document.querySelector('[data-action="submit-presenter"]')&&!node<HTMLButtonElement>('[data-action="submit-presenter"]').disabled,"Actual quote and owner ready");
  if(scenario==="cards") {
    check(cards().length===6,"Initial chooser must show six actual thumbnail cards, not names in a select");
    check(cards()[0].querySelector("img")&&cards()[1].querySelector("video")&&cards()[2].querySelector("img"),"Image, video and legacy avatar thumbnails remain visible");
    const preview=cards()[0].querySelector("video");check(preview,"Video preview exists even when avatar also has a poster");
    cards()[0].dispatchEvent(new MouseEvent("mouseover",{bubbles:true}));await wait(()=>!preview.paused,"Hover starts muted video preview");
    cards()[0].dispatchEvent(new MouseEvent("mouseout",{bubbles:true}));await wait(()=>preview.paused&&preview.currentTime===0,"Leaving stops and rewinds preview");
  } else if(scenario==="more") {
    await click('[data-action="more-avatars"]');check(node('[role="dialog"]').querySelectorAll('[role="radio"]').length===9,"More opens all real avatars in existing modal");
    await click('[role="dialog"] [role="radio"]:nth-child(8)');check(project().avatarId==="avatar-8"&&!document.querySelector('[role="dialog"]'),"More selection persists and closes");
    check(cards().length<=6&&Array.from(cards()).some(card=>card.getAttribute("aria-checked")==="true"&&card.textContent?.includes("Presenter 8")),"Beyond-six selection remains visible and marked selected");
    check(currentFactory().lastAvatarId==="avatar-8","Selection remembers last avatar");
    await click('[data-action="more-avatars"]');await click('[role="dialog"] [role="radio"]:nth-child(9)');
    check(node<HTMLButtonElement>('[data-action="submit-presenter"]').disabled,"Missing bound voice still blocks submit");
  } else if(scenario==="compact") {
    const segment=node('.work-input-panel .settings-segment'), form=node('.work-form-content');
    check(segment.getBoundingClientRect().width<form.getBoundingClientRect().width-24,"Mode switch must be compact, not stretch across the row");
  } else if(scenario==="upload-area") {
    // Use the public mode control on the old component too, to diagnose the upload regression.
    await click('.work-input-panel > div [role="radiogroup"] [role="radio"]:last-child');
    const dropArea=document.querySelector('.work-recording-drop');check(dropArea,"Recording needs a styled accessible video drop/pick area");
    check(getComputedStyle(input()).display==="none"||input().getBoundingClientRect().width<=1,"Native file chooser chrome is visually hidden");
    check(dropArea.textContent?.includes("4 GB")&&dropArea.textContent?.includes("video"),"Clear video-only size hint");
    check(document.querySelector('[data-action="pick-work-recording"]'),"Accessible file picker button");
    let nativePick=false;input().addEventListener("click",event=>{event.preventDefault();nativePick=true;},{once:true});
    node<HTMLButtonElement>('[data-action="pick-work-recording"]').focus();check(document.activeElement===node('[data-action="pick-work-recording"]'),"Picker is keyboard focusable");
    await click('[data-action="pick-work-recording"]');check(nativePick,"Public picker activates the real hidden file input");
    const transfer=new DataTransfer();transfer.items.add(videoFile());dropArea.dispatchEvent(new DragEvent("dragover",{bubbles:true,cancelable:true,dataTransfer:transfer}));await frame();
    check(dropArea.classList.contains("is-dragging"),"Valid drag has visible drop target feedback");dropArea.dispatchEvent(new DragEvent("dragleave",{bubbles:true}));await frame();
  } else if(scenario==="upload"||scenario==="retry") {
    await recorded();holdUpload=true;uploadFailure=scenario==="retry";await select(videoFile());
    await wait(()=>releaseUpload,"Real upload reached commit");check(node('progress').getAttribute("value") === "95","Real chunk progress displayed");
    check(input().disabled&&node<HTMLButtonElement>('[data-action="pick-work-recording"]').disabled,"Picking and replacing locked while upload in flight");
    await drop([videoFile("duplicate.webm")]);check(uploadNames.length===1,"Busy drop cannot replace upload");
    holdUpload=false;releaseUpload!();releaseUpload=undefined;
    if(scenario==="retry") {
      await wait(()=>document.querySelector('.cf-error'),"Upload error visible");check(!project().recordedVideo,"Failure never creates recording");
      await wait(()=>!input().disabled,"Explicit same-file retry enabled");uploadFailure=false;await select(videoFile());
    }
    await wait(()=>project().recordedVideo&&document.querySelector('[data-recording-transcription]'),"Actual recording stored and transcription card preserved");
    check(project().recordedVideo?.name==="my-recording.webm"&&project().durationSeconds!>0&&project().autoEdit===false,"Real upload semantics and metadata preserved");
    check(node('.work-recording-drop').textContent?.includes("my-recording.webm"),"Uploaded filename visible");
    check(node('[data-action="pick-work-recording"]').textContent?.includes("Replace"),"Explicit replacement action");
    await drop([videoFile("replacement.webm")]);await wait(()=>project().recordedVideo?.name==="replacement.webm","Valid video drag replaces recording");
  } else if(scenario==="invalid") {
    await recorded();await select(new File(["no"],"notes.txt",{type:"text/plain"}));await wait(()=>document.querySelector('[data-recording-validation]'),"Invalid selected file explained");
    await drop([new File(["no"],"image.png",{type:"image/png"})]);check(uploadNames.length===0,"Invalid drag never reaches upload");
    await drop([videoFile("one.webm"),videoFile("two.webm")]);check(uploadNames.length===0,"Multiple files rejected, not silently truncated");
    await select(new File([],"empty.webm",{type:"video/webm"}));check(uploadNames.length===0,"Empty video rejected");
    const oversized=videoFile();Object.defineProperty(oversized,"size",{value:4*1024**3+1});await select(oversized);check(uploadNames.length===0,"Video larger than 4 GB rejected before metadata/upload");
    await select(videoFile());await wait(()=>project().recordedVideo,"Valid retry clears validation");check(!document.querySelector('[data-recording-validation]'),"Validation error clears on success");
  } else if(scenario==="pending-modal") {
    await click('[data-action="more-avatars"]');await patch({presenterStatus:"queued"});
    const card=node<HTMLButtonElement>('[role="dialog"] [role="radio"]:nth-child(8)');check(card.disabled,"An already open modal also locks when a job starts");card.click();
    check(project().avatarId==="avatar-1","Disabled modal cannot mutate selection");
  } else if(scenario==="pending-upload") {
    await recorded();holdUpload=true;await select(videoFile());await wait(()=>releaseUpload,"Upload paused at commit");
    await patch({editStatus:"running"});holdUpload=false;releaseUpload!();releaseUpload=undefined;await frame();await frame();
    check(!project().recordedVideo&&project().editStatus==="running","A newly pending job blocks an old upload from replacing active media");
  } else if(scenario==="signed-out") {
    await recorded();owner=null;window.dispatchEvent(new Event("nexcut-account-changed"));await wait(()=>input().disabled,"Signed-out picker disabled");
    await drop([videoFile()]);check(!uploadNames.length,"Signed-out drop cannot upload");
  } else if(scenario.startsWith("pending-")) {
    const kind=scenario.slice(8);if(kind!=="avatar") await recorded();
    await patch(kind==="edit"?{editStatus:"running"}:kind==="asr"?{recordedVideo:{upload:"old.webm",name:"old.webm",accountId:"owner",transcriptionStatus:"running"}}:{presenterStatus:"running"});
    check(Array.from(document.querySelectorAll<HTMLButtonElement>('.work-presenter-mode button')).every(button=>button.disabled),"Pending job locks mode switch");
    if(kind==="avatar") {check(Array.from(cards()).every(card=>(card as HTMLButtonElement).disabled),"Pending job locks avatar selection");check(node<HTMLButtonElement>('[data-action="more-avatars"]').disabled,"Pending job locks More");}
    else {check(input().disabled,"Pending job locks native picker too");await drop([videoFile()]);check(!uploadNames.length,"Pending job rejects drop");}
  } else if(scenario==="owner-late"||scenario==="project-late"||scenario==="unmount-late") {
    await recorded();holdUpload=true;await select(videoFile());await wait(()=>releaseUpload,"Upload paused at external boundary");
    if(scenario==="owner-late") {owner="other-owner";window.dispatchEvent(new Event("nexcut-account-changed"));}
    if(scenario==="project-late") {workId="other";render();}
    if(scenario==="unmount-late") {visible=false;render();}
    await frame();holdUpload=false;releaseUpload!();releaseUpload=undefined;await frame();await frame();
    check(currentFactory().projects.every(item=>!item.recordedVideo&&!item.steps?.some(step=>step.stage==="presenter")),"Late old-owner upload cannot mutate any Work");
    if(scenario==="project-late") {await recorded();check(!input().disabled,"New Work has no stale busy state");}
  } else if(scenario==="avatar-retry") {
    avatarFailure=true;window.dispatchEvent(new Event("nexcut-account-changed"));await wait(()=>document.querySelector('.work-avatar-picker [role="alert"]'),"Avatar read failure visible");
    avatarFailure=false;await click('[data-action="retry-work-avatars"]');await wait(()=>cards().length===6,"Explicit list retry restores visual chooser");
  } else if(scenario==="submit-auto-edit") {
    await patch({autoEdit:true});await wait(()=>!node<HTMLButtonElement>('[data-action="submit-presenter"]').disabled,"Both configured quotes ready");
    check(node('.work-consent-card').textContent?.includes("17 credits"),"Configured cost remains visible beside explicit consent");
    const editQuote=calls.find(call=>call.path==="/api/jobs/quote");check(editQuote&&JSON.parse(editQuote.body!).durationSeconds===60,"Existing auto-edit quote uses existing setup, not a fake cost");
    check(!paidInputs.length,"Enabling auto-edit and quoting never generates");
    await click('[data-action="submit-presenter"]');await wait(()=>project().presenterStatus==="queued","Explicit generation records presenter job");
    check(project().editChoices?.preset==="clean"&&project().autoEdit===true,"Existing automatic edit choices preserved for completion handoff");
    check(paidInputs.length===1&&paidInputs[0].avatarId==="avatar-1","Only user-confirmed presenter submission");
  } else if(scenario==="insufficient-quote") {
    insufficientQuote=true;await click('[data-action="more-avatars"]');await click('[role="dialog"] [role="radio"]:nth-child(8)');
    await wait(()=>calls.some(call=>call.body?.includes('"avatarId":"avatar-8"')),"New selection gets its own configured quote");await frame();
    check(node<HTMLButtonElement>('[data-action="submit-presenter"]').disabled,"Insufficient configured quote blocks paid generation");
  } else if(scenario==="submit-retry"||scenario==="submit-refresh-retry") {
    paidFailure=true;await click('[data-action="submit-presenter"]');await wait(()=>document.querySelector('.cf-error'),"Paid failure surfaced");
    check(paidInputs.length===1&&!project().presenterJobId,"No paid automatic retry");
    if(scenario==="submit-refresh-retry") {window.dispatchEvent(new Event("nexcut-account-changed"));await frame();await wait(()=>!node<HTMLButtonElement>('[data-action="submit-presenter"]').disabled,"Fresh same-owner quote ready");}
    paidFailure=false;await click('[data-action="submit-presenter"]');
    await wait(()=>project().presenterStatus==="queued","Explicit quoted consent retry records real presenter job");
    check(paidInputs.length===2&&paidInputs[0].idempotencyKey===paidInputs[1].idempotencyKey,"Retry keeps idempotency identity");
  } else if(scenario==="localization") {
    await i18n.changeLanguage("zh-CN");await frame();check(node('.work-presenter-mode').textContent?.includes("数字人"),"Chinese mode copy");
    await recorded();check(node('.work-recording-drop').textContent?.includes("视频"),"Chinese upload copy");
  } else throw Error("Unknown scenario: "+scenario);
  if(!scenario.startsWith("submit-")) noPaid();check(!unexpected.length,"Only authorized boundary mocks: "+unexpected.join(","));
  return {scenario,uploadNames,paid:paidInputs.length,realInternalWiring:true,unexpectedBoundaries:unexpected.length};
};
declare global {interface Window {workPresenterProbe:typeof probe}}
window.workPresenterProbe=probe;
