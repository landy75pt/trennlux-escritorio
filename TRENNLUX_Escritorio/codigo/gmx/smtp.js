export async function submit(socket,{from,to,password,message}){
  const reader=socket.readable.getReader(),writer=socket.writable.getWriter();
  const encoder=new TextEncoder(),decoder=new TextDecoder();
  let buffer='',submitted=false;
  async function reply(code){
    for(let lines=0;lines<100;lines++){
      while(!buffer.includes('\r\n')){
        const chunk=await reader.read();
        if(chunk.done||buffer.length>65536)throw Error('Connection closed');
        buffer+=decoder.decode(chunk.value,{stream:true});
      }
      const end=buffer.indexOf('\r\n'),line=buffer.slice(0,end);
      buffer=buffer.slice(end+2);
      if(!/^\d{3}[ -]/.test(line))throw Error('Invalid reply');
      if(line[3]==='-')continue;
      if(Number(line.slice(0,3))!==code){
        if(/^[45]/.test(line))submitted=false;
        throw Error('SMTP rejection');
      }
      return;
    }
    throw Error('Invalid reply');
  }
  async function command(value,code){
    await writer.write(encoder.encode(value+'\r\n'));
    await reply(code);
  }
  try{
    await reply(220);await command('EHLO rav-assist.local',250);
    const credentials=btoa(String.fromCharCode(...encoder.encode('\0'+from+'\0'+password)));
    await command('AUTH PLAIN '+credentials,235);
    await command('MAIL FROM:<'+from+'>',250);
    await command('RCPT TO:<'+to+'>',250);
    await command('DATA',354);
    submitted=true;
    await command(message.replace(/^\./gm,'..')+'\r\n.',250);
    return {state:'accepted'};
  }catch{return {state:submitted?'unknown':'rejected'}}
  finally{reader.releaseLock();writer.releaseLock()}
}
