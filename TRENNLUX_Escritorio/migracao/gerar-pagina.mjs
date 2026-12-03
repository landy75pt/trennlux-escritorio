// Gera exportar.html (página local com o marcador «Exportar TRENNLUX») a partir de exportar.js.
import fs from 'node:fs';
const src=fs.readFileSync(new URL('./exportar.js',import.meta.url),'utf8').split('\n').filter(l=>!l.trim().startsWith('//')).join('\n');
const href='javascript:'+encodeURIComponent(src);
const esc=s=>s.replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
const html=`<!doctype html><html lang="pt-PT"><meta charset="utf-8"><title>Exportar TRENNLUX</title>
<style>body{font:16px/1.55 system-ui;background:#f6f2ec;color:#221d17;max-width:640px;margin:48px auto;padding:0 20px}
h1{font-size:24px}a.bm{display:inline-block;padding:12px 20px;border-radius:12px;background:linear-gradient(180deg,#f3c75a,#e0a93a);border:1px solid #b8821f;color:#28231c;font-weight:700;text-decoration:none;cursor:grab}
ol li{margin:8px 0}.note{background:#fff;border:1px solid #e7dfd3;border-radius:12px;padding:12px 16px;font-size:14px;color:#736a5f}</style>
<h1>Exportar os dados do TRENNLUX Escritório</h1>
<ol>
<li>Mostra a barra de marcadores do navegador (<b>Ctrl+Shift+B</b>).</li>
<li>Arrasta este botão para a barra de marcadores: <a class="bm" href="${esc(href)}">Exportar TRENNLUX</a></li>
<li>Abre o TRENNLUX Escritório atual, com a sessão iniciada.</li>
<li>Carrega no marcador <b>Exportar TRENNLUX</b> e espera pela mensagem «Concluído».</li>
<li>O ficheiro <b>TRENNLUX-dados-AAAA-MM-DD.zip</b> fica nas Transferências. Guarda-o num local seguro e não o envies por e-mail nem pelo chat.</li>
</ol>
<p class="note">Só lê dados: não altera, não apaga e não envia nada para fora do teu computador. Se o marcador não fizer nada, abre a consola do navegador (F12 → Consola), cola o conteúdo de <code>exportar.js</code> e carrega em Enter.</p>
</html>`;
fs.writeFileSync(new URL('./exportar.html',import.meta.url),html);
console.log('exportar.html',html.length,'bytes');
