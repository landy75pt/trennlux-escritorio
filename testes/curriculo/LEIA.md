# Teste do «Novo currículo»

Usa o servidor de teste do salão (Worker real + R2 e Access simulados). Antes, junta uma cliente RAV e um cliente do Escritório ao R2 simulado (ver `e2e.cjs`, clientes `maria-1` e `joao-2`).

```
node testes/salao/servidor.mjs &
node testes/curriculo/e2e.cjs      # SHOTS=pasta guarda os PDF dos 6 modelos e capturas
```
A foto de teste é um desenho gerado, não uma pessoa real.
