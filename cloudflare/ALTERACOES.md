# Alterações ao Worker publicado

Base: código do Worker `trennlux-escritorio` em produção a 03.12.2026 (versão de 09:30 UTC), lido diretamente da Cloudflare.

## 03.12.2026 — Caixa com contador de atendimento
- O ecrã **Caixa** abre com o cartão «Atendimento»: escolher o cliente, Iniciar / Pausar / Parar / Reiniciar.
- Enquanto conta, mostra o valor **a cobrar** em tempo real à tarifa do escritório (CHF 120/hora; mínimo CHF 25, como já fazia o servidor).
- Ao parar, abre o resumo habitual (envelopes, cartas, Pago, Imprimir) e a fatura entra no período da Caixa.
- Testado localmente com R2 simulado: iniciar a partir da Caixa, contador, valor, parar e resumo, sem erros na consola.

## 04.12.2026 — Selos e impressões no contador da Caixa
- O cartão «Atendimento» da Caixa tem botões − / + para **Selos / envelopes** (CHF 3.50/un.) e **Impressões** (CHF 5.00/un.).
- O valor «A cobrar» soma em tempo real o tempo (CHF 120/hora, mínimo CHF 25) com os selos e as impressões.
- As quantidades ficam guardadas no aparelho durante o atendimento (sobrevivem a recarregar a página) e passam para o resumo ao parar.
- A versão de 03.12 (contador na Caixa) nunca tinha sido publicada na Cloudflare. Adicionado `.github/workflows/publicar.yml` para publicar automaticamente a partir do GitHub.
- Testado localmente com R2 simulado: 2 selos + 1 impressão = CHF 37.00, recarregar, parar, resumo com as mesmas quantidades, Pago — sem erros na consola.

## 03.12.2026 — Ícone 3D
- Ícones `/escritorio/icon-180.png`, `icon-192.png` e `icon-512.png`: pássaro dourado em relevo (3D), com mais brilho, sombra e halo sobre fundo castanho-escuro.

## 05.12.2026 — Ícone novo
- Ícones `/escritorio/icon-180.png`, `icon-192.png`, `icon-512.png`, `/icon-192.png`, `/icon-512.png` e `/icon.png`: ave dourada do logotipo (desenho enviado pelo Carlos), sem brilho à volta, sobre castanho muito escuro, a ocupar 80 % da largura.
- `imagens/trennlux-icone.png`: cópia pública para a página de entrada da Cloudflare Access.
- Endereços dos ícones com `?v=20261205` (manifesto e páginas), para o computador e o telemóvel notarem que o ícone mudou.

## 05.12.2026 — Caixa: cliente opcional e procura por nome
- «Iniciar atendimento» já não obriga a escolher cliente. Sem cliente, a fatura fica como «Cliente de passagem».
- O campo «Cliente (opcional)» procura por nome ou n.º enquanto se escreve; Enter escolhe quando há só um resultado; «Mudar» troca o cliente escolhido.
- Se não houver correspondência: «+ Criar cliente … com o n.º N», com N = último n.º da lista + 1; o cliente criado fica escolhido.
- Testado localmente com R2 simulado: procura, criação do n.º 105, atendimento sem cliente, atendimento com cliente com selos e impressões (CHF 37.00) — sem erros na consola.

## 05.12.2026 — Nome da aplicação
- Manifesto (name e short_name), título no iPhone e título da página principal passam a «Trennlux».
