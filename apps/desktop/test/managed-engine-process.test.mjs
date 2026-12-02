import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, mkdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";
import { register } from "node:module";
import test from "node:test";
register(new URL("./helpers/ts-import-hooks.mjs", import.meta.url));
const { NexcutEngineSupervisor } = await import("../electron/main/nexcut-engine/supervisor.ts");
const PYTHON = process.env.NEXCUT_TEST_PYTHON;
const ENGINE_CODE = process.env.NEXCUT_TEST_ENGINE_CODE;

test("real Python owner process exits idle, survives busy disposal and supports safe reattachment", { timeout: 30000, skip: !PYTHON || !ENGINE_CODE ? "Set explicit isolated engine-code and existing Python test paths" : false }, async t => {
  const temp = await realpath(await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "engine-process-")));
  t.after(() => rm(temp, { recursive:true, force:true }));
  const root=join(temp,"data");await mkdir(root);await mkdir(join(root,"tools"));
  const code=join(temp,"tools");await mkdir(code);
  await writeFile(join(code,"engine_runtime.py"),await readFile(join(ENGINE_CODE,"tools/engine_runtime.py")));
  const entry=join(code,"engine.py");
  await writeFile(entry, `import sys,os,json,argparse\nfrom pathlib import Path\nfrom http.server import BaseHTTPRequestHandler\nsys.path.insert(0,str(Path(__file__).parent))\nimport engine_runtime as rt\np=argparse.ArgumentParser();p.add_argument('--port',type=int);p.add_argument('--data-root');p.add_argument('--owner-token-stdin',action='store_true');a=p.parse_args()\nroot=rt.canonical_root(a.data_root);token=rt.read_owner_token(sys.stdin.buffer)\nclass Handler(BaseHTTPRequestHandler):\n def log_message(self,*args):pass\n def send(self,status,body):\n  data=json.dumps(body).encode();self.send_response(status);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)\n def do_GET(self):\n  if self.path=='/api/health':return self.send(200,{'ok':True,'root':str(root),'service':rt.SERVICE,'protocolVersion':rt.PROTOCOL_VERSION,'pid':os.getpid(),'ready':self.server.runtime.ready,'features':{'localDirector':False,'localExtract':False}})\n  self.send(404,{})\n def do_POST(self):\n  status=self.server.runtime.request_shutdown(self.headers.get('X-NexCut-Engine-Owner'));self.send(status,{'ok':status==200})\n  if status==200:\n   import threading\n   threading.Thread(target=self.server.shutdown,daemon=True).start()\nrt.serve(root,a.port,Handler,lambda server:None,owner_token=token,busy_probe=lambda:(root/'busy').exists())\n`);
  // Supervisor target remains fixed; remap only its injected transport to a
  // private ephemeral test port, never the user's actual editing engine.
  const reserve=createServer();await new Promise(r=>reserve.listen(0,"127.0.0.1",r));const port=reserve.address().port;await new Promise(r=>reserve.close(r));
  const config={root,python:PYTHON,entry};const children=[];
  t.after(async () => { for (const child of children) if (child.exitCode === null && child.signalCode === null) { const exited=once(child,"exit");child.kill("SIGTERM");await exited; } });
  const fetchImpl=(url,init)=>fetch(String(url).replace("127.0.0.1:47321",`127.0.0.1:${port}`),init);
  const spawnImpl=(file,args,options)=>{const copied=[...args];copied[copied.indexOf("--port")+1]=String(port);const child=spawn(file,copied,{...options,env:{...options.env,HOME:temp,USERPROFILE:temp}});children.push(child);return child;};
  const make=()=>new NexcutEngineSupervisor({config,fetchImpl,spawnImpl,probeTimeoutMs:500,startTimeoutMs:5000,pollMs:30});
  const first=make();t.after(()=>first.dispose());
  assert.equal((await first.ensure()).source,"managed");assert.equal(children.length,1);
  const waitExit=once(children[0],"exit");await first.dispose();await waitExit;
  await writeFile(join(root,"busy"),"synthetic work");
  const busy=make();t.after(()=>busy.dispose());assert.equal((await busy.ensure()).source,"managed");
  const retained=children[1];await busy.dispose();assert.equal(retained.exitCode,null);
  const attached=make();t.after(()=>attached.dispose());assert.equal((await attached.ensure()).source,"external");assert.equal(children.length,2);await attached.dispose();assert.equal(retained.exitCode,null);
  await rm(join(root,"busy"));
  // Only the test owner retained the private stdin capability; a new app never
  // receives it. Capture it in the test spawn seam for deterministic cleanup.
  // On test completion, a process signal is permitted only for this isolated
  // fixture if its owner was intentionally discarded while busy.
  retained.kill("SIGTERM");await once(retained,"exit");
  assert.equal(await readFile(join(root,".nexcut-engine.lock")).then(()=>true),true);
});
