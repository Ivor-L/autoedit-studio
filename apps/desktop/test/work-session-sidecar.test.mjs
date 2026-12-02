import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { once } from "node:events";
import { createInterface } from "node:readline";
import test from "node:test";
import { fileURLToPath } from "node:url";

test("real sidecar retires reused ordinary runtime on Host Work upgrade and rejects stale launch purpose", {timeout:30000}, async t => {
  let requests=0; let toolExecutions=0; let hostPurpose;
  const server=createServer(async(req,res)=>{
    for await(const _part of req) {} requests++;
    const call=requests===2;
    const delta=call?{role:"assistant",tool_calls:[{index:0,id:"work-bash",type:"function",function:{name:"Bash",arguments:JSON.stringify({command:"curl must-not-run"})}}]}:{role:"assistant",content:"Text discussion only."};
    res.writeHead(200,{"content-type":"text/event-stream"});res.end(`data: ${JSON.stringify({choices:[{index:0,delta,finish_reason:call?"tool_calls":"stop"}]})}\n\ndata: [DONE]\n\n`);
  });
  server.listen(0,"127.0.0.1");await once(server,"listening");
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const child=spawn(process.execPath,[fileURLToPath(new URL("../../../packages/agent-runtime/dist/sidecar.js",import.meta.url))],{stdio:["pipe","pipe","pipe"],env:{...process.env,PI_DESKTOP_PLAN_UI_PROBE:"1"}});
  t.after(()=>child.kill());let stderr="";child.stderr.on("data",chunk=>{stderr+=chunk;});
  const lines=createInterface({input:child.stdout});t.after(()=>lines.close());
  const responses=new Map();const terminal=new Map();const ends=[];const events=[];
  const send=value=>child.stdin.write(JSON.stringify({jsonrpc:"2.0",...value})+"\n");
  lines.on("line",line=>{
    const value=JSON.parse(line);
    if(value.method==="host.proxy"){
      const method=value.params.method;
      if(method==="session.get")send({id:value.id,result:{session:{id:"session",messages:[],...(hostPurpose?{purpose:hostPurpose}:{})}}});
      else if(method==="tools.fileBatchCapabilities")send({id:value.id,result:{version:1,supported:false}});
      else if(method==="session.appendMessage")send({id:value.id,result:{ok:true}});
      else if(method==="tools.execute"){toolExecutions++;send({id:value.id,result:{ok:true,content:"must not dispatch"}});}
      else send({id:value.id,error:{code:-32601,message:"Unexpected fixture Host "+method}});
    }else if(value.id){responses.get(value.id)?.(value);responses.delete(value.id);}
    else if(value.method==="agent.event"){
      events.push(value.params);
      if(value.params.event.type==="agent_end"){
        ends.push(value.params.turnId);terminal.get(value.params.turnId)?.();terminal.delete(value.params.turnId);
      }
    }
  });
  let next=0;
  const rpc=(method,params)=>new Promise((resolve,reject)=>{
    const id=String(++next);const timer=setTimeout(()=>reject(new Error("RPC timeout: "+stderr)),10000);
    responses.set(id,value=>{clearTimeout(timer);resolve(value);});send({id,method,params});
  });
  const ended=id=>ends.includes(id)?Promise.resolve():new Promise(resolve=>terminal.set(id,resolve));
  const params={sessionId:"session",mode:"agent",content:"Plain Chat without preamble",thinkingLevel:"off",
    commandShell:{id:"bash",label:"Bash",dialect:"posix",available:true,isDefault:true},
    provider:{id:"fixture",name:"Fixture",modelId:"fixture",apiKey:"fixture",apiStyle:"chat_completions",supportsReasoning:false,supportedThinkingLevels:["off"],baseUrl:`http://127.0.0.1:${server.address().port}/v1`}};
  assert.equal((await rpc("agent.prompt",{...params,turnId:"normal"})).result?.accepted,true);await ended("normal");
  const first=await rpc("agent.testRuntimeIdentity",{sessionId:"session"});
  hostPurpose="nexcut-work-discussion";
  const stale=await rpc("agent.prompt",{...params,turnId:"stale"});assert.ok(stale.error);assert.equal(requests,1);
  assert.equal((await rpc("agent.prompt",{...params,purpose:hostPurpose,turnId:"work"})).result?.accepted,true);await ended("work");
  const second=await rpc("agent.testRuntimeIdentity",{sessionId:"session"});
  assert.notEqual(first.result.runtimeId,second.result.runtimeId);
  assert.equal(toolExecutions,0);
  assert.ok(events.some(({event})=>event.type==="tool_end"&&event.toolCallId==="work-bash"&&event.isError));
  assert.ok(JSON.stringify(events).includes("WORK_ACTION_REQUIRED"));
});
