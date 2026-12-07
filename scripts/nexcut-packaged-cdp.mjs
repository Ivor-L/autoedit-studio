import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';

export function assertPackagedState(state) {
  const app=state?.version, update=state?.update, project=state?.project, engine=state?.engine;
  if(app?.ok!==true||app.data?.name!=='NexCut'||app.data?.platform!=='win32'||app.data?.arch!=='x64'||
    !app.data?.version||app.data?.version!==app.data?.hostVersion||app.data?.hostProtocolVersion!==11||
    update?.ok!==true||update.data?.mode!=='disabled'||update.data?.automaticSupported!==false||
    project?.ok!==true||project.data?.removed!==false||project.data?.sessionsRemoved!==0||
    engine?.ok!==true||engine.data?.status!==200)throw new Error('Native NexCut packaged Host/preload/update/engine probe failed');
  let health;try{health=JSON.parse(engine.data.body);}catch{throw new Error('Invalid packaged engine health');}
  if(health?.service!=='nexcut-editing-engine'||health.ready!==true||health.protocolVersion!==1||!Number.isInteger(health.pid))throw new Error('Invalid packaged engine identity');
}
export async function connectCdp(url) {
  const socket=new WebSocket(url);await new Promise((r,j)=>{socket.addEventListener('open',r,{once:true});socket.addEventListener('error',()=>j(new Error('CDP connect failed')),{once:true})});
  let id=0;const waiting=new Map(),events=[];
  socket.addEventListener('message',event=>{const data=JSON.parse(event.data);if(data.id){const p=waiting.get(data.id);if(!p)return;waiting.delete(data.id);clearTimeout(p.timer);data.error?p.reject(new Error('CDP request failed')):p.resolve(data.result);}else events.push(data)});
  const send=(method,params={})=>new Promise((resolve,reject)=>{const n=++id,timer=setTimeout(()=>{waiting.delete(n);reject(new Error('CDP request timeout'));},20000);waiting.set(n,{resolve,reject,timer});socket.send(JSON.stringify({id:n,method,params}));});
  return {send,events,close(){for(const p of waiting.values()){clearTimeout(p.timer);p.reject(new Error('CDP closed'));}waiting.clear();socket.close();}};
}
async function unusedPort(){const server=createServer();await new Promise((r,j)=>{server.once('error',j);server.listen(0,'127.0.0.1',r)});const port=server.address().port;await new Promise(r=>server.close(r));return port;}
export async function probeDesktop(executable,home,env) {
  const port=await unusedPort();let launched=false,connection;
  const child=spawn(executable,[`--user-data-dir=${join(home,'chromium')}`,'--remote-debugging-address=127.0.0.1',`--remote-debugging-port=${port}`],{cwd:home,env,stdio:['ignore','pipe','pipe']});
  child.on('error',()=>{});let output='';for(const s of[child.stdout,child.stderr])s.on('data',b=>{output=(output+String(b)).slice(-16384)});
  try {
    const end=Date.now()+90000;let page;
    while(!page){
      try{const response=await fetch(`http://127.0.0.1:${port}/json/list`,{signal:AbortSignal.timeout(1000)});const pages=await response.json();page=pages.find(p=>p.type==='page'&&p.url.includes('app.asar')&&!p.url.includes('?'));}catch{}
      if(Date.now()>end)throw new Error('Packaged Windows renderer startup timed out');
      if(!page)await new Promise(r=>setTimeout(r,100));
    }
    launched=true;connection=await connectCdp(page.webSocketDebuggerUrl);
    await connection.send('Runtime.enable');await connection.send('Log.enable');
    const evaluate=async expression=>{const r=await connection.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error('Packaged renderer evaluation failed');return r.result.value;};
    while(!await evaluate('Boolean(window.piDesktop&&document.body?.textContent)')){if(Date.now()>end)throw new Error('Packaged preload bridge timed out');await new Promise(r=>setTimeout(r,100));}
    const state=await evaluate(`(async()=>{const a=window.piDesktop,c=a.channels.invoke;return {version:await a.invoke(c.appGetVersion),update:await a.invoke(c.updatesGetState),project:await a.invoke(c.projectRemove,{path:'nexcut-windows-probe-unknown-project'}),engine:await a.invoke(c.nexcutEngineRequest,{id:'windows-probe-health',path:'/api/health',method:'GET'})};})()`);
    writeFileSync(join(home, 'package-state.json'), JSON.stringify(state, null, 2));
    assertPackagedState(state);
    const errors=connection.events.filter(e=>e.method==='Runtime.exceptionThrown'||(e.method==='Runtime.consoleAPICalled'&&e.params.type==='error'));
    if(errors.length)throw new Error('Packaged renderer console/exception errors');
    console.log('PASS packaged NexCut Host/preload/update-disabled/engine IPC and clean renderer');
    return {version:state.version.data.version,hostVersion:state.version.data.hostVersion,protocol:11,engineReady:true,updateMode:'disabled',consoleErrors:0};
  } catch(error) { console.error('Native packaged probe:',error.message,'process output:',output); throw error;
  } finally {
    writeFileSync(join(home,'process-output.log'),output);
    if(connection){try{await connection.send('Browser.close')}catch{}connection.close();}
    if(child.exitCode===null){await Promise.race([new Promise(r=>child.once('exit',r)),new Promise(r=>setTimeout(r,6000))]);}
    if(child.exitCode===null||!launched){
      const killer=spawn(join(env.SYSTEMROOT,'System32/taskkill.exe'),['/PID',String(child.pid),'/T','/F'],{stdio:'ignore'});killer.on('error',()=>child.kill());await new Promise(r=>{killer.once('exit',r);killer.once('error',r)});
    }
  }
}
