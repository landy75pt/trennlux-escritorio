import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const rows=new Map(),prefix='person/',id='sample',key=prefix+'clients/'+id;
const bucket={
 async get(k){if(!rows.has(k))return null;const s=rows.get(k);return {json:async()=>JSON.parse(s),etag:'rev'}},
 async put(k,s,o){if(o?.onlyIf?.etagDoesNotMatch&&rows.has(k))return null;rows.set(k,s);return {}},
 async delete(k){rows.delete(k)}, async head(k){return rows.has(k)}
};
let calls=0,message;
const ctx=vm.createContext({crypto,TextEncoder,TextDecoder,Response,Uint8Array,btoa,atob,encoder:new TextEncoder(),json:(v,s=200)=>Response.json(v,{status:s}),idOK:()=>true,overlaps:()=>false,write:async(b,k,c)=>b.put(k,JSON.stringify(c)),fetch:async(url,opts)=>{
 calls++;assert.equal(url,'https://eu-api.smtp2go.com/v3/email/mime');message=Buffer.from(JSON.parse(opts.body).mime_email,'base64').toString();return Response.json({data:{succeeded:1,failed:0,email_id:'receipt'}});
}});
vm.runInContext(fs.readFileSync('src/mail-name.js','utf8'),ctx);
vm.runInContext(fs.readFileSync('src/mail.js','utf8'),ctx);
const env={RAV_RELAY_TOKEN:'synthetic-protection-key'},cfg={from:'office@example.org',apiKey:'api-synthetic-test-credential'};
await ctx.mailConfig(env,bucket,prefix,cfg);assert.ok(!rows.get(prefix+'mail-settings/central').includes(cfg.apiKey));
const app={id:'offer',docs:[],job:'Reinigung'},client={name:'Célia Maria da Silva',active:true,profile:{email:'celia@example.net'},apps:[app]};
rows.set(key,JSON.stringify(client));
const request={json:async()=>({appId:'offer',to:'jobs@example.com',subject:'Bewerbung',body:'Guten Tag'})};
assert.equal((await ctx.sendMail({...request,scheduled:true},env,bucket,prefix,id)).status,422);
assert.equal((await ctx.sendMail(request,env,bucket,prefix,id)).status,200);
assert.match(message,/Reply-To: celia@example.net\r\n/);
assert.ok(message.includes(Buffer.from('Célia Silva').toString('base64')+'?= <office@example.org>'));
assert.equal(JSON.parse(rows.get(key)).apps[0].providerReceipt,'receipt');
assert.equal((await ctx.sendMail(request,env,bucket,prefix,id)).status,409);assert.equal(calls,1);
