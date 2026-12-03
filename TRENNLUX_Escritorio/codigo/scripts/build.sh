#!/usr/bin/env bash
set -euo pipefail

project_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
dist_root="$project_root/dist"

cd "$project_root"
node scripts/assemble.mjs
rm -rf "$dist_root"
mkdir -p "$dist_root/server" "$dist_root/.openai"
cp "$project_root/worker/index.js" "$dist_root/server/index.js"
cp "$project_root/.openai/hosting.json" "$dist_root/.openai/hosting.json"

echo "Built $dist_root"

# Versão para alojamento próprio na Cloudflare (identidade via Cloudflare Access).
# Os ficheiros grandes (OCR e HEIC) saem do código e passam a ser servidos do R2
# (prefixo _assets/), para o Worker caber no plano gratuito.
node -e '
const fs=require("fs");let app=fs.readFileSync("worker/index.js","utf8");
const cut=(start,end,value)=>{const a=app.indexOf(start),b=app.indexOf(end,a);if(a<0||b<0||app.indexOf(start,a+1)>=0)throw Error("bloco não encontrado: "+start);app=app.slice(0,a)+start+value+app.slice(b)};
cut("const expressAssets=",";\nconst expressPage=","{}");
cut("const heicSource=",";\nconst sheetjsSource=","\"\"");
const marker="export default {async fetch(req,env,ctx){";
if(app.split(marker).length!==2)throw Error("entrada da aplicação não encontrada");
const assets=fs.readdirSync("src/vendor/express").filter(n=>n.endsWith(".gz")).map(n=>n.slice(0,-3));
fs.writeFileSync("worker/standalone.js",app.replace(marker,"const trennluxApp={async fetch(req,env,ctx){")+"\nconst standaloneAssets="+JSON.stringify(assets)+";\n"+"const exportSource="+JSON.stringify(fs.readFileSync("../migracao/exportar.js","utf8"))+";\n"+fs.readFileSync("src/standalone-import.js","utf8")+"\n"+fs.readFileSync("src/standalone.js","utf8"));
'
echo "Built worker/standalone.js"
