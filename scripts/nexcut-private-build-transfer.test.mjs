import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { encrypt, decrypt, keyBytes, capability } from './nexcut-private-build-transfer.mjs';
import { assertPackagedState } from './nexcut-packaged-cdp.mjs';

const key='a'.repeat(64);
test('private envelope round trips and rejects tampering/wrong keys before admitting plaintext',async t=>{
 const dir=await mkdtemp(join(process.env.PI_SCRATCH_DIR??tmpdir(),'private-transfer-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const input=join(dir,'in'),encrypted=join(dir,'sealed'),output=join(dir,'out');await writeFile(input,Buffer.from('private runtime '.repeat(2000)));await encrypt(input,encrypted,key);await decrypt(encrypted,output,key);assert.deepEqual(await readFile(output),await readFile(input));
 await assert.rejects(decrypt(encrypted,join(dir,'wrong'),'b'.repeat(64)),/authentication/);assert.equal(existsSync(join(dir,'wrong')),false);assert.equal(existsSync(join(dir,'wrong.partial')),false);
 const data=await readFile(encrypted);data[25]^=1;await writeFile(join(dir,'tampered'),data);await assert.rejects(decrypt(join(dir,'tampered'),join(dir,'bad'),key),/authentication/);assert.equal(existsSync(join(dir,'bad')),false);
 await assert.rejects(encrypt(input,output,key),/already exists/);assert.deepEqual(await readFile(output),await readFile(input));
});
test('private capabilities reject plaintext URLs, credentials, fragments and header injection',()=>{
 assert.equal(keyBytes(key).length,32);assert.throws(()=>keyBytes('x'));
 for(const url of ['http://example.com/x?q=1','https://user:pass@example.com/x?q=1','https://example.com/x','https://example.com/x?q=1#frag'])assert.throws(()=>capability({url}));
 assert.throws(()=>capability({url:'https://example.com/x?q=1',headers:{bad:'a\r\nb'}}));
 assert.equal(capability({url:'https://example.com/x?q=1'}).url.protocol,'https:');
});
const state=()=>({version:{ok:true,data:{name:'NexCut',platform:'win32',arch:'x64',version:'0.23.1-internal.11',hostVersion:'0.23.1-internal.11',hostProtocolVersion:11}},update:{ok:true,data:{mode:'disabled',automaticSupported:false}},project:{ok:true,data:{removed:false,sessionsRemoved:0}},engine:{ok:true,data:{status:200,body:JSON.stringify({service:'nexcut-editing-engine',protocolVersion:1,pid:42,ready:true})}}});
test('packaged acceptance uses real Host/preload/updater/engine identity without empty-provider assumptions',()=>{
 assert.doesNotThrow(()=>assertPackagedState(state()));for(const change of [s=>s.version.data.name='Electron',s=>s.version.data.hostVersion='old',s=>s.update.data.mode='in-app',s=>s.engine.data.status=503,s=>s.project.data.removed=true,s=>s.engine.data.body='{}']){const s=state();change(s);assert.throws(()=>assertPackagedState(s));}
});
