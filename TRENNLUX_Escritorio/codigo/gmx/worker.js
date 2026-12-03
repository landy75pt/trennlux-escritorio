import { connect } from 'cloudflare:sockets';
import { submit } from './smtp.js';

export default {async fetch(request,env){
  if(request.method!=='POST'||!env.RAV_RELAY_TOKEN||request.headers.get('Authorization')!=='Bearer '+env.RAV_RELAY_TOKEN)
    return new Response(null,{status:403});
  const data=await request.json();
  const email=/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
  if(!email.test(data.from)||!/@gmx\.(ch|de|net|at|com)$/i.test(data.from)||!email.test(data.to)||
    typeof data.password!=='string'||!data.password||typeof data.message!=='string'||data.message.length>24000000)
    return Response.json({state:'rejected'},{status:400});
  let socket;
  try{
    socket=connect({hostname:'mail.gmx.net',port:465},{secureTransport:'on'});
    const timer=setTimeout(()=>socket.close().catch(()=>{}),30000);
    try{return Response.json(await submit(socket,data))}finally{clearTimeout(timer)}
  }catch{return Response.json({state:'rejected'})}
  finally{if(socket)await socket.close().catch(()=>{})}
}};
