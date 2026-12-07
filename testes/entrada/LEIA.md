# Teste da entrada própria do Escritório (Face ID e código por e-mail)

```
RESEND_SIMULADO=/tmp/entrada-mails.jsonl node testes/salao/servidor.mjs &
RESEND_SIMULADO=/tmp/entrada-mails.jsonl node testes/entrada/e2e.cjs     # SHOTS=pasta guarda capturas
```

Usa um autenticador virtual do Chromium no lugar do Face ID. Os e-mails não saem: ficam no ficheiro indicado.
