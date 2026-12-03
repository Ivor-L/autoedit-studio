import assert from "node:assert/strict";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

const block = value => "```nexcut-action\n" + JSON.stringify(value) + "\n```";
test("Work paid intents: exact bounded object, completed owned assistant text only", async t => {
  const f = await contentFactorySsr(t);
  const { parseWorkPaidAction: parse } = await f.load("/src/features/content-factory/workPaidActions.ts");
  const message = {id:"answer",role:"assistant",status:"complete",content:block({action:"presenter"})};
  for (const action of ["presenter", "edit"]) assert.deepEqual(parse({...message,content:block({action})},"owned",false), {action,sourceMessageId:"answer",sourceSessionId:"owned"});
  assert.ok(parse({...message,content:"Review this suggestion.\n"+message.content+"\nNo action yet."},"owned",false));
  assert.ok(parse({...message,content:message.content.replaceAll("\n","\r\n")},"owned",false));
  for (const patch of [{id:""},{role:"user"},{role:"tool"},{role:"system"},{status:"streaming"},{status:"aborted"},{status:"error"},{status:undefined},{error:{}},{isError:true},{outputTruncated:true},{parentToolCallId:"delegate"},{nestedParentToolCallId:"tool"},{agentName:"delegate"},{sessionMessage:{}},{toolName:"paid"},{toolCallId:"paid"},{toolArgs:{}},{toolResult:{}},{toolStatus:"success"}]) assert.equal(parse({...message,...patch},"owned",false),null,JSON.stringify(patch));
  const raw = text => "```nexcut-action\n"+text+"\n```";
  for (const content of ["normal local writing",block({action:"script"}),block({action:"PRESENTER"}),block(["presenter"]),block(null),block({}),block({action:["edit"]}),block({action:"edit",price:0}),block({action:"edit",accountId:"other"}),block({action:"edit",path:"/fake.mp4"}),block({action:"presenter",avatarId:"injected"}),block({action:"presenter",provider:"injected"}),block({action:"edit",params:{}}),message.content+"\n"+message.content,message.content+"\n```nexcut-action\n",raw('{"action":"edit","action":"presenter"}'),raw('{"action":"edit"} trailing'),raw('{"action":"edit",}'),raw('null'),raw('true'),raw('{bad json}'),raw(' '.repeat(130)+'{"action":"edit"}'),"x".repeat(8001)+message.content,message.content.replace("nexcut-action","json"),message.content.slice(0,-3),"```markdown\n"+message.content+"\n```",message.content.replace("{",'{"__proto__":{},')]) assert.equal(parse({...message,content},"owned",false),null,content.slice(0,150));
  for (const whitespace of ["\u00a0", "\u000c", "\u000b", "\u2028"]) assert.equal(parse({...message,content:raw('{'+whitespace+'"action":"edit"}')},"owned",false),null,"Only JSON whitespace is accepted");
  assert.equal(parse(message,"owned",true),null); assert.equal(parse(message,"",false),null);
});
