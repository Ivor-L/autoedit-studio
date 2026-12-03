// One-object, expiring HTTPS capabilities; no account credentials or public artifacts.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync } from 'node:fs';
import { open, rename, rm, stat } from 'node:fs/promises';
import { request } from 'node:https';
import { resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const MAGIC = Buffer.from('NXBUILD1');
const LIMIT = 8 * 1024 ** 3;
export function keyBytes(value) {
  if (typeof value !== 'string' || !/^[a-f0-9]{64}$/.test(value)) throw new Error('Invalid private build encryption key');
  return Buffer.from(value, 'hex');
}
export function capability(value) {
  const url = new URL(value?.url);
  if (url.protocol !== 'https:' || url.username || url.password || url.hash || !url.search) throw new Error('Private transfer requires a signed direct HTTPS URL');
  const headers = value.headers ?? {};
  if (typeof headers !== 'object' || Array.isArray(headers) || Object.entries(headers).some(([k,v]) => !/^[a-z0-9-]+$/i.test(k) || typeof v !== 'string' || /[\r\n]/.test(v))) throw new Error('Invalid signed transfer headers');
  return { url, headers };
}
async function newOutput(output) {
  if (existsSync(output) || existsSync(output + '.partial')) throw new Error('Private transfer output already exists');
  return output + '.partial';
}
export async function encrypt(input, output, key) {
  const partial = await newOutput(output), nonce = randomBytes(12), secret = keyBytes(key);
  const cipher = createCipheriv('aes-256-gcm', secret, nonce);
  cipher.setAAD(MAGIC);
  try {
    const file = await open(partial, 'wx', 0o600);
    await file.write(Buffer.concat([MAGIC, nonce])); await file.close();
    await pipeline(createReadStream(input), cipher, createWriteStream(partial, { flags: 'a' }));
    const file2 = await open(partial, 'a'); await file2.write(cipher.getAuthTag()); await file2.close();
    await rename(partial, output);
  } catch { await rm(partial, { force: true }); throw new Error('Private build encryption failed'); }
}
export async function decrypt(input, output, key) {
  const partial = await newOutput(output), size = (await stat(input)).size;
  if (size < 36 || size > LIMIT) throw new Error('Invalid encrypted build size');
  try {
    const file = await open(input, 'r'), header = Buffer.alloc(20), tag = Buffer.alloc(16);
    try { await file.read(header,0,20,0); await file.read(tag,0,16,size-16); } finally { await file.close(); }
    if (!header.subarray(0,8).equals(MAGIC)) throw new Error('Invalid private build envelope');
    const cipher = createDecipheriv('aes-256-gcm', keyBytes(key), header.subarray(8));
    cipher.setAAD(MAGIC); cipher.setAuthTag(tag);
    await pipeline(createReadStream(input, { start:20, end:size-17 }), cipher, createWriteStream(partial, { flags:'wx', mode:0o600 }));
    await rename(partial, output); // Plaintext is never admitted before authentication.
  } catch { await rm(partial, { force:true }); throw new Error('Private build authentication failed'); }
}
export async function download(spec, output, expected) {
  const {url,headers} = capability(spec), partial = await newOutput(output);
  if (expected !== undefined && !/^[a-f0-9]{64}$/.test(expected)) throw new Error('Invalid private input digest');
  try {
    const response = await new Promise((accept,reject) => {
      const req = request(url,{method:'GET',headers,timeout:60000},accept);
      req.on('timeout',()=>req.destroy());req.on('error',reject);req.end();
    });
    if (response.statusCode !== 200) { response.resume(); throw new Error('download status'); }
    let bytes=0;const hash=createHash('sha256');
    response.on('data',chunk=>{bytes+=chunk.length;hash.update(chunk);if(bytes>LIMIT)response.destroy(new Error('size'));});
    await pipeline(response,createWriteStream(partial,{flags:'wx',mode:0o600}));
    const digest=hash.digest('hex');if(expected!==undefined&&digest!==expected)throw new Error('digest');
    await rename(partial,output);return digest;
  } catch { await rm(partial,{force:true});throw new Error('Private object download/digest failed'); }
}
export async function upload(spec, input) {
  const {url,headers}=capability(spec),size=(await stat(input)).size;
  if(size>LIMIT)throw new Error('Private output too large');
  try {
    await new Promise((accept,reject)=>{
      const req=request(url,{method:'PUT',headers:{...headers,'content-length':String(size)},timeout:120000},res=>{
        res.resume();res.on('end',()=>res.statusCode===200?accept():reject(new Error('status')));
      });req.on('timeout',()=>req.destroy());req.on('error',reject);
      const stream=createReadStream(input);stream.on('error',reject);stream.pipe(req);
    });
  } catch {throw new Error('Private object upload failed');}
}
if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const [mode,input,output]=process.argv.slice(2), config=JSON.parse(process.env.NEXCUT_WINDOWS_TRANSFER??'{}');
  if(mode==='receive') {await download(config.input,input,config.inputSha256);await decrypt(input,output,config.key);}
  else if(mode==='send') {await encrypt(input,output,config.key);await upload(config.output,output);}
  else throw new Error('Use receive <encrypted-file> <plain-file> or send <plain-file> <encrypted-file>');
  console.log('Private build transfer completed');
}
