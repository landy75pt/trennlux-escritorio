import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
const read=p=>fs.readFileSync(p,'utf8');
export const withButtons=html=>html.replace('/*TRENNLUX_BUTTONS*/',()=>read('src/trennlux-buttons.css')).replace('/*TRENNLUX_DESIGN*/',()=>read('src/trennlux-design.css')).replace('/*OFFICE_CLOCK*/',()=>read('src/office-clock.js'));
const logo='data:image/png;base64,'+fs.readFileSync('src/trennlux-logo.png').toString('base64');
function officePage(template,title,moduleStyles=''){
 const shell=read('src/office-shell.html')
  .replace('__OFFICE_TITLE__',title)
  .replace('/*OFFICE_REFRESH_CSS*/',()=>read('src/office-refresh.css'))
  .replace('/*MODULE_STYLES*/',()=>moduleStyles);
 return withButtons(read(template).replace('<!--OFFICE_SHELL-->',()=>shell))
  .replace('/*OFFICE_NAVIGATION*/',()=>read('src/office-navigation.js'))
  .replaceAll('__LOGO__',logo);
}
export const ravPage=officePage('src/app.html','RAV Assist · TRENNLUX Escritório',read('src/rav-workspace.css'));
const zip=execFileSync('python3',['-c',`import io,zipfile,sys
from pathlib import Path
out=io.BytesIO()
with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
 for p in sorted(Path('arquivo').iterdir()):
  if p.is_file() and p.suffix in ('.md','.txt','.py','.ps1'): z.write(p,p.name)
sys.stdout.buffer.write(out.getvalue())`]);
export const officeSources=read('src/office-zip.js')+'\nconst heicSource='+JSON.stringify(read('src/vendor/heic-to.min.js'))+';\nconst sheetjsSource='+JSON.stringify(read('src/vendor/xlsx.full.min.js'))+';\nconst officeHTML='+JSON.stringify(officePage('src/office.html','TRENNLUX · Escritório').replace('/*OFFICE_TIMER*/',()=>read('src/office-timer.js').replace('/*OFFICE_CLOCK*/',()=>read('src/office-clock.js'))).replace('__PAYMENT_COINS_MP3__',()=>fs.readFileSync('src/payment-coins-575574.mp3').toString('base64')).replace('/*ARCHIVE_BROWSER*/',()=>read('src/office-zip.js')+'\n'+read('src/archive-browser.js')).replace('/*PAYROLL_UI*/',()=>['payroll-docs','payroll-sync-ui','payroll-ui'].map(name=>read('src/'+name+'.js')).join('\n')).replace(/__WORLD_([012])__/g,(_,i)=>'data:image/webp;base64,'+fs.readFileSync('src/world-watches/'+i+'.webp').toString('base64')).replaceAll('__LOGO__',logo).replace('/*OFFICE_RECEIPT*/',()=>read('src/office-receipt.js')).replace('/*REDE_READER*/',()=>read('src/rede-reader.js')))+';\nconst taxHTML='+JSON.stringify(withButtons(read('src/impostos.html')))+';\nconst archiveZip='+JSON.stringify(zip.toString('base64'))+';\n'+read('src/rede-import.js')+'\n'+['payroll-tax','payroll-engine','payroll-server','payroll-sync','payroll-export','office-server'].map(name=>read('src/'+name+'.js')).join('\n')+'\n';

export const form11Source=fs.readFileSync('src/vendor/estv-form11.pdf').toString('base64');
