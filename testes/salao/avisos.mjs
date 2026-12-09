// Avisos de marcações novas (Web Push) nas apps da Flávia e da Marisa (09.12.2026).
// Inscreve um «telemóvel» simulado, faz uma marcação na página pública e decifra o aviso que sairia para a Apple.
// Corre: node testes/salao/avisos.mjs
import fs from 'node:fs';import nc from 'node:crypto';import {spawn} from 'node:child_process';
const ok=(c,m)=>{console.log((c?'ok  ':'FALHOU: ')+m);if(!c)process.exitCode=1};
const PORT=8827,B='http://127.0.0.1:'+PORT,TOK='/tmp/avisos-tokens.json',PF='/tmp/avisos-push.jsonl';fs.rmSync(PF,{force:true});
const kp=await crypto.subtle.generateKey({name:'Ed25519'},true,['sign','verify']);
const pub=Buffer.from(await crypto.subtle.exportKey('raw',kp.publicKey)).toString('base64');
const srv=spawn('node',[new URL('servidor.mjs',import.meta.url).pathname],{env:{...process.env,PORT:String(PORT),SEED:'1',PONTE_PUBLIC_KEY:pub,TOKENS:TOK,PUSH_SIMULADO:PF},stdio:['ignore','pipe','inherit']});
await new Promise(r=>srv.stdout.on('data',d=>String(d).includes('pronto')&&r()));
const T=JSON.parse(fs.readFileSync(TOK));
const sign=async(method,host,path)=>{const ts=String(Date.now());return {'X-Ponte-Ts':ts,'X-Salao-Host':host,'X-Ponte-Sig':Buffer.from(await crypto.subtle.sign({name:'Ed25519'},kp.privateKey,new TextEncoder().encode([ts,method,host,path].join('\n')))).toString('base64')}};
const hk=(salt,ikm,info,n)=>Buffer.from(nc.hkdfSync('sha256',ikm,salt,info,n));
// Decifra como o telemóvel (RFC 8291), escrito à parte do Worker.
function decrypt(body,ecdh,auth){const salt=body.subarray(0,16),rs=body.readUInt32BE(16),idl=body[20],as=body.subarray(21,21+idl),ct=body.subarray(21+idl);
 const ua=ecdh.getPublicKey(),shared=ecdh.computeSecret(as);
 const ikm=hk(auth,shared,Buffer.concat([Buffer.from('WebPush: info\0'),ua,as]),32);
 const cek=hk(salt,ikm,Buffer.from('Content-Encoding: aes128gcm\0'),16),nonce=hk(salt,ikm,Buffer.from('Content-Encoding: nonce\0'),12);
 const d=nc.createDecipheriv('aes-128-gcm',cek,nonce);d.setAuthTag(ct.subarray(ct.length-16));const pt=Buffer.concat([d.update(ct.subarray(0,ct.length-16)),d.final()]);
 ok(rs===4096&&pt[pt.length-1]===2,'registo único aes128gcm');return JSON.parse(pt.subarray(0,pt.length-1).toString())}
try{
 for(const host of ['flaviapereira.taskio.ch','marisa.taskio.ch']){
  const req=async(m,path,body,ck='')=>fetch(B+path,{method:m,redirect:'manual',body,headers:{...await sign(m,host,path),Origin:'https://'+host,...(ck?{Cookie:ck}:{}),...(body&&typeof body==='string'&&body[0]==='{'?{'Content-Type':'application/json'}:{})}});
  await req('GET','/salao');
  const cfg=await (await fetch('http://127.0.0.1:'+(PORT+1)+'/trennlux/salao/config.json')).json(),cid=Object.keys(cfg.salons).find(k=>cfg.salons[k].host===host);
  const code=(await (await fetch(B+'/escritorio/salao/api',{method:'POST',headers:{Cookie:'CF_Authorization='+T.carlos,Origin:B,'X-RAV-Write':'1','Content-Type':'application/json'},body:JSON.stringify({action:'code',company:cid})})).json()).code;
  const sw=await req('GET','/salao/sw.js');ok(sw.status===200&&/javascript/.test(sw.headers.get('content-type'))&&(await sw.text()).includes('showNotification'),host+': /salao/sw.js servido');
  ok((await req('GET','/salao/avisos')).status===401,host+': sem entrar não dá a chave');
  const le=await req('POST','/salao/entrar','k='+encodeURIComponent(code));const ck=le.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ');ok(le.status===303,host+': entrou com o código');
  const caixa=await (await req('GET','/salao/caixa',undefined,ck)).text();ok(caixa.includes('/salao/sw.js')&&caixa.includes('requestPermission'),host+': a caixa liga os avisos sozinha');
  const chave=(await (await req('GET','/salao/avisos',undefined,ck)).json()).chave;ok(/^[A-Za-z0-9_-]{87}$/.test(chave||''),host+': chave pública VAPID');
  const ecdh=nc.createECDH('prime256v1');ecdh.generateKeys();const auth=nc.randomBytes(16),b64=x=>Buffer.from(x).toString('base64url');
  const sub={endpoint:'https://web.push.apple.com/teste-'+cid,keys:{p256dh:b64(ecdh.getPublicKey()),auth:b64(auth)}};
  ok((await req('POST','/salao/avisos',JSON.stringify({...sub,endpoint:'https://mal.exemplo.com/x'}),ck)).status===400,host+': endereço de avisos estranho recusado');
  ok((await (await req('POST','/salao/avisos',JSON.stringify(sub),ck)).json()).ok,host+': telemóvel inscrito');
  await req('POST','/salao/avisos',JSON.stringify({...sub,endpoint:'https://web.push.apple.com/gone'}),ck);
  // Marcação na página pública
  const api=await (await req('GET','/salao/marcar/api')).json(),sv=api.servicos[0][1][0],dia=api.dias[2];
  const horas=(await (await req('GET','/salao/marcar/api?dia='+dia+'&servico='+encodeURIComponent(sv[0]))).json()).horas;
  const n0=fs.existsSync(PF)?fs.readFileSync(PF,'utf8').trim().split('\n').filter(Boolean).length:0;
  const rb=await req('POST','/salao/marcar/api',JSON.stringify({servico:sv[0],data:dia,hora:horas[0],nome:'Ana Teste',tel:'079 123 45 67',lingua:'pt',consent:true}));ok((await rb.json()).ok,host+': marcação feita ('+sv[0]+', '+dia+' '+horas[0]+')');
  const sent=fs.readFileSync(PF,'utf8').trim().split('\n').slice(n0).map(JSON.parse),mine=sent.find(x=>x.url===sub.endpoint);
  ok(sent.length===2&&mine,host+': aviso enviado para os 2 telemóveis inscritos');
  const [jh,jc,js]=mine.headers.Authorization.match(/^vapid t=([^,]+), k=(.+)$/)[1].split('.'),k=mine.headers.Authorization.match(/k=(.+)$/)[1];
  const vk=nc.createPublicKey({key:{kty:'EC',crv:'P-256',x:b64(Buffer.from(k,'base64url').subarray(1,33)),y:b64(Buffer.from(k,'base64url').subarray(33))},format:'jwk'});
  ok(nc.verify('sha256',Buffer.from(jh+'.'+jc),{key:vk,dsaEncoding:'ieee-p1363'},Buffer.from(js,'base64url'))&&JSON.parse(Buffer.from(jc,'base64url')).aud==='https://web.push.apple.com'&&k===chave,host+': assinatura VAPID válida');
  ok(mine.headers['Content-Encoding']==='aes128gcm'&&mine.headers.TTL,host+': cabeçalhos do aviso');
  const msg=decrypt(Buffer.from(mine.body,'base64'),ecdh,auth);console.log('    aviso:',JSON.stringify(msg));
  ok(msg.title==='Nova marcação'&&msg.body.includes('Ana Teste')&&msg.body.includes(sv[0])&&msg.body.includes(horas[0])&&msg.url==='/salao/caixa#marcacoes'&&msg.n===1,host+': texto do aviso certo (abre nos pedidos, bolinha 1)');
  const subs=await (await fetch('http://127.0.0.1:'+(PORT+1)+encodeURIComponent('trennlux/salao/avisos/'+cid+'.json').replace(/^/,'/'))).json();
  ok(subs.subs.length===1&&subs.subs[0].endpoint===sub.endpoint,host+': telemóvel desaparecido (410) saiu da lista');
  // App de iPhone (App Store): token nativo da Apple (APNs)
  const topic=host.startsWith('marisa')?'ch.taskio.marisa':'ch.taskio.flavia',tok='ab'.repeat(32);
  ok((await req('POST','/salao/avisos',JSON.stringify({apns:'zz'}),ck)).status===400,host+': token nativo inválido recusado');
  ok((await (await req('POST','/salao/avisos',JSON.stringify({apns:tok}),ck)).json()).ok,host+': iPhone (app nativa) inscrito');
  const n1=fs.readFileSync(PF,'utf8').trim().split('\n').length;
  const h2=(await (await req('GET','/salao/marcar/api?dia='+dia+'&servico='+encodeURIComponent(sv[0]))).json()).horas;
  ok((await (await req('POST','/salao/marcar/api',JSON.stringify({servico:sv[0],data:dia,hora:h2[0],nome:'Bea Teste',tel:'079 123 45 68',lingua:'de',consent:true}))).json()).ok,host+': segunda marcação');
  const sent2=fs.readFileSync(PF,'utf8').trim().split('\n').slice(n1).map(JSON.parse),ap=sent2.find(x=>x.url.startsWith('https://api.push.apple.com/'));
  ok(sent2.length===2&&ap&&ap.url.endsWith('/3/device/'+tok),host+': aviso para a web e para a app nativa');
  const apb=JSON.parse(Buffer.from(ap.body,'base64').toString()),aj=JSON.parse(Buffer.from(ap.headers.authorization.split(' ')[1].split('.')[0],'base64url'));
  ok(ap.headers['apns-topic']===topic&&ap.headers['apns-push-type']==='alert'&&aj.kid==='ABC123DEFG'&&apb.aps.alert.title==='Nova marcação'&&apb.aps.alert.body.includes('Bea Teste')&&apb.aps.badge===2&&apb.url==='/salao/caixa#marcacoes',host+': aviso nativo certo ('+topic+', bolinha 2)');
  const caixa2=await (await req('GET','/salao/caixa',undefined,ck)).text();ok(caixa2.includes('bolinha do ícone = pedidos')&&caixa2.includes('setBadge'),host+': caixa atualiza a bolinha');
  ok(!(await (await req('GET','/salao')).text()).includes('setAppBadge')&&!(await (await req('GET','/salao/marcar')).text()).includes('requestPermission'),host+': página das clientes sem avisos nem bolinha');
  // Política de privacidade (App Store)
  const pv=await req('GET','/salao/privacidade'),pt=await pv.text(),de=await (await req('GET','/salao/privacidade?l=de')).text();
  ok(pv.status===200&&pt.includes('Política de privacidade')&&pt.includes(host.startsWith('marisa')?'Marisa':'Flávia')&&de.includes('Datenschutzerklärung'),host+': política de privacidade PT e DE');
  ok((await (await req('GET','/salao')).text()).includes('/salao/privacidade'),host+': link da privacidade na página pública');
 }
}finally{srv.kill()}
