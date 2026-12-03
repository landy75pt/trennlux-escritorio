import fs from 'node:fs';
import {expressPDF} from './express-pdf.mjs';
const read=name=>fs.readFileSync('src/express/'+name,'utf8');
const dir='src/vendor/express/';
const packed=Object.fromEntries(fs.readdirSync(dir).filter(n=>n.endsWith('.gz')).map(n=>[n.slice(0,-3),fs.readFileSync(dir+n).toString('base64')]));
export const expressSources=expressPDF+'const expressConsumer='+JSON.stringify(fs.readFileSync('express-worker/process.py','utf8'))+';\nconst expressAssets='+JSON.stringify(packed)+';\nconst expressPage='+JSON.stringify(read('page.html').replace('/*EXPRESS_STYLES*/',()=>read('style.css')).replaceAll('__LOGO__','data:image/png;base64,'+fs.readFileSync('src/trennlux-logo.png').toString('base64')))+';\nconst expressScripts='+JSON.stringify({'sha256.mjs':fs.readFileSync(dir+'sha256.mjs','utf8'),'app.js':read('domain.js')+read('reader.js')+read('ui.js')})+';\n'+read('domain.js')+read('reader.js').split('let exPdfLib')[0]+read('documents.js')+read('server.js')+read('jobs.js')+read('register.js')+'\n';
