# Alterações ao Worker publicado

Base: código do Worker `trennlux-escritorio` em produção a 03.12.2026 (versão de 09:30 UTC), lido diretamente da Cloudflare.

## 03.12.2026 — Caixa com contador de atendimento
- O ecrã **Caixa** abre com o cartão «Atendimento»: escolher o cliente, Iniciar / Pausar / Parar / Reiniciar.
- Enquanto conta, mostra o valor **a cobrar** em tempo real à tarifa do escritório (CHF 120/hora; mínimo CHF 25, como já fazia o servidor).
- Ao parar, abre o resumo habitual (envelopes, cartas, Pago, Imprimir) e a fatura entra no período da Caixa.
- Testado localmente com R2 simulado: iniciar a partir da Caixa, contador, valor, parar e resumo, sem erros na consola.

## 03.12.2026 — Ícone 3D
- Ícones `/escritorio/icon-180.png`, `icon-192.png` e `icon-512.png`: pássaro dourado em relevo (3D), com mais brilho, sombra e halo sobre fundo castanho-escuro.
