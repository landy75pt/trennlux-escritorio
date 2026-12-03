#!/usr/bin/env bash
# Publica worker/standalone.js na conta Cloudflare do titular.
# A chave da API nunca está neste ficheiro: o pedido leva-a do ambiente
# (cabeçalho Authorization injetado pelo proxy, ou CF_API_TOKEN se definido).
# Uso: CF_ACCOUNT=<id> bash scripts/publicar-cloudflare.sh [--assets]
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
: "${CF_ACCOUNT:?Definir CF_ACCOUNT}"
SCRIPT=${CF_SCRIPT:-trennlux-escritorio}
BUCKET=${CF_BUCKET:-trennlux-escritorio}
API="https://api.cloudflare.com/client/v4/accounts/$CF_ACCOUNT"
AUTH=(-H "Authorization: Bearer ${CF_API_TOKEN:-proxy-injected}")
ok(){ python3 -c 'import json,sys;d=json.load(sys.stdin);print("ok" if d.get("success") else d.get("errors"));sys.exit(0 if d.get("success") else 1)'; }

npm run build >/dev/null
node --test scripts/test-standalone.mjs >/dev/null

if [[ "${1:-}" == "--assets" ]]; then
  for f in src/vendor/express/*.gz; do
    n=$(basename "$f")
    echo -n "R2 _assets/express/$n: "
    curl -sS -X PUT "${AUTH[@]}" --data-binary "@$f" "$API/r2/buckets/$BUCKET/objects/_assets/express/$n" | ok
  done
  echo -n "R2 _assets/heic-1.6.7.js: "
  curl -sS -X PUT "${AUTH[@]}" --data-binary @src/vendor/heic-to.min.js "$API/r2/buckets/$BUCKET/objects/_assets/heic-1.6.7.js" | ok
fi

# Variáveis não secretas: só as indicadas nesta execução mudam; as restantes e os segredos mantêm-se (keep_bindings).
META=$(python3 - "$BUCKET" <<'EOF'
import json,os,sys
plain={k:os.environ[k] for k in ("ACCESS_TEAM","ACCESS_AUD","ALLOWED_EMAILS","OWNER_ID","RAV_EXTRA_LOGIN") if os.environ.get(k)}
bindings=[{"type":"r2_bucket","name":"BUCKET","bucket_name":sys.argv[1]}]+[{"type":"plain_text","name":k,"text":v} for k,v in plain.items()]
print(json.dumps({"main_module":"standalone.js","compatibility_date":"2025-12-01","bindings":bindings,"keep_bindings":["secret_text","plain_text"],"observability":{"enabled":True}}))
EOF
)
echo -n "Worker $SCRIPT: "
curl -sS -X PUT "${AUTH[@]}" "$API/workers/scripts/$SCRIPT" \
  -F "metadata=$META;type=application/json" \
  -F "standalone.js=@worker/standalone.js;type=application/javascript+module" | ok
echo -n "workers.dev: "
curl -sS -X POST "${AUTH[@]}" -H 'Content-Type: application/json' -d '{"enabled":true,"previews_enabled":false}' "$API/workers/scripts/$SCRIPT/subdomain" | ok
