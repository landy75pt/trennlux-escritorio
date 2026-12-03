import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
// Make the text-only adapter a lexical sibling of the pinned PDF.js parser.
// Its decoder stays lazy, preserving startup time for other office modules.
const core=gunzipSync(fs.readFileSync('src/vendor/express/pdf.worker.min.mjs.gz')).toString();
const boundary='globalThis.pdfjsWorker={WorkerMessageHandler};export{WorkerMessageHandler};';
if(!core.trimEnd().endsWith(boundary))throw Error('Verificar o adaptador da versão de PDF.js.');
export const expressPDF='let exNativeParser;function exOpenNative(bytes){exNativeParser??=(()=>{'+
 core.slice(0,core.lastIndexOf(boundary))+fs.readFileSync('src/express/pdf-text.js','utf8')+'\nreturn exPdfTextDocument;})();return exNativeParser(bytes)}\n';
