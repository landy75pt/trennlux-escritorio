# Teste ponta a ponta da app do salão

Corre o Worker real (`cloudflare/standalone.js`) com um R2 e um Cloudflare Access simulados, e usa o Playwright como o escritório e como a cliente.

```
node testes/salao/servidor.mjs &      # porta 8787 (app) e 8788 (inspeção do R2 simulado)
node testes/salao/e2e.cjs             # imprime "ok …" por verificação; SHOTS=pasta guarda capturas
```

Nada sai para fora: pedidos externos são bloqueados no servidor de teste.
