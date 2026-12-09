# Teste da entrada própria do Escritório (Face ID e palavra-passe)

```
PORT=8894 TOKENS=/tmp/ent-t.json node testes/salao/servidor.mjs &
PORT=8894 TOKENS=/tmp/ent-t.json node testes/entrada/e2e.cjs     # SHOTS=pasta guarda capturas
```

Usa um autenticador virtual do Chromium no lugar do Face ID. A ativação faz-se com a sessão do Access simulada (cookie CF_Authorization).
