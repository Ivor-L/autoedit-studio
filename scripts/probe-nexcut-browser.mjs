import { spawn } from 'node:child_process';
import { existsSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectCdp } from './nexcut-packaged-cdp.mjs';

export async function probeBrowser(executable, home, env=process.env) {
  mkdirSync(home,{recursive:true});
  const profile=join(home,'browser-profile');
  const child=spawn(executable,['--headless=new','--disable-gpu','--disable-background-networking','--disable-sync','--disable-extensions','--no-first-run','--no-default-browser-check',`--user-data-dir=${profile}`,'--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','about:blank'],{env,cwd:home,stdio:['ignore','pipe','pipe']});
  let connection,output='';child.on('error',e=>{output+=e.message});for(const s of[child.stdout,child.stderr])s.on('data',b=>{output=(output+String(b)).slice(-8000)});
  try {
    const end=Date.now()+45000;let page;
    while(!page){
      if(child.exitCode!==null)throw new Error('Native browser exited before CDP readiness: '+output);
      try{const port=Number(readFileSync(join(profile,'DevToolsActivePort'),'utf8').split('\n')[0]);if(Number.isInteger(port)&&port>0){const pages=await(await fetch(`http://127.0.0.1:${port}/json/list`,{signal:AbortSignal.timeout(1000)})).json();page=pages.find(p=>p.type==='page');}}catch{}
      if(Date.now()>end)throw new Error('Native browser CDP readiness timeout: '+output);
      if(!page)await new Promise(r=>setTimeout(r,100));
    }
    connection=await connectCdp(page.webSocketDebuggerUrl);
    const result=await connection.send('Runtime.evaluate',{expression:'document.body.innerHTML="<h1>NexCut native browser</h1>"; 6*7',returnByValue:true});
    if(result.result?.value!==42)throw new Error('Native browser JavaScript execution failed');
    const shot=await connection.send('Page.captureScreenshot',{format:'png'});
    if(!shot.data||Buffer.from(shot.data,'base64').length<100)throw new Error('Native browser render failed');
    writeFileSync(join(home,'browser-probe.png'),Buffer.from(shot.data,'base64'));
    console.log('PASS native browser sandboxed CDP execution and screenshot');
  }finally{
    if(connection){try{await connection.send('Browser.close')}catch{}connection.close();}
    if(child.exitCode===null){await Promise.race([new Promise(r=>child.once('exit',r)),new Promise(r=>setTimeout(r,4000))]);}
    if(child.exitCode===null){
      if(process.platform==='win32'){const killer=spawn(join(env.SYSTEMROOT??'C:/Windows','System32/taskkill.exe'),['/PID',String(child.pid),'/T','/F'],{stdio:'ignore'});await new Promise(r=>{killer.once('exit',r);killer.once('error',r)});}else child.kill();
    }
  }
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await probeBrowser(process.argv[2],process.argv[3]);
