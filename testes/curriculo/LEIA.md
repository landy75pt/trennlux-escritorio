# Teste do «Novo currículo»

Usa o servidor de teste do salão (Worker real + R2 e Access simulados). Antes, junta uma cliente RAV e um cliente do Escritório ao R2 simulado (ver `e2e.cjs`, clientes `maria-1` e `joao-2`).

```
IA_SIMULADA=/tmp/ia.json node testes/salao/servidor.mjs &
node testes/curriculo/e2e.cjs      # SHOTS=pasta guarda os PDF dos 6 modelos e capturas
node testes/curriculo/importar.cjs # importar currículo antigo (IA simulada), guardar automático, carta espontânea
```
Com `IA_SIMULADA`, o servidor responde como a IA da Cloudflare com um currículo fixo e guarda nesse ficheiro o que lhe foi enviado.
A foto de teste é um desenho gerado, não uma pessoa real.
