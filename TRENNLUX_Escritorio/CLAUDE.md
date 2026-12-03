# TRENNLUX Escritório — contexto para Claude Code

Este diretório é uma exportação entregue ao titular em 2 de dezembro de 2026. O projeto original continua publicado. A tarefa inicial é analisar o projeto existente e preparar a continuidade com base no código e nas provas disponíveis.

## Ler primeiro

1. `LEIA_PRIMEIRO.txt`: localização, conteúdo, execução e limites da entrega.
2. `documentacao/CONTEXTO_FUNCIONAL.txt`: requisitos e decisões do Carlos.
3. `documentacao/MAPA_TECNICO.txt`: arquitetura e caminhos reais no código.
4. `documentacao/ACESSOS_E_CONFIGURACAO.txt`: acessos confirmados, integrações e segredos por obter.
5. `documentacao/VALIDACAO.txt` e `configuracao/estado_verificado.json`.

## Proveniência

- Código: pasta `codigo/`.
- Site: `appgprj_6b01ab62d5d08191afbf7ebadeaf48d7`.
- Versão publicada: 136.
- Commit: `f3f4c568b837ed377d6d0cc172e89c581f2d7721`.
- Aplicação: https://rav-assist-trennlux.silva725678.chatgpt.site/escritorio
- Titular: Carlos Silva; conta confirmada no Sites: silva@trennlux.ch.
- Idioma: português de Portugal.

## Comandos da cópia local

Executar dentro de `codigo/`:

```sh
npm run build
npm run validate
npm test
npm run dev -- --host 127.0.0.1 --port 3000
```

Requer Node, Bash e python3. O preview tem apenas dados fictícios em memória. O README original do starter está desatualizado: editar módulos em `src/`; `scripts/assemble.mjs` gera `worker/index.js`.

## Contexto técnico essencial

Worker ESM em JavaScript/HTML, com R2 no binding `BUCKET`; D1 não está configurado. O Supabase referido no código pertence à integração com o Taskio. RAV Assist está integrado no escritório. Os dados de produção, o histórico Git e as credenciais de sessão não estão neste pacote.

O código depende de identidade confiável injetada pelo ChatGPT Sites. Não transpor a autenticação fictícia do preview para um alojamento real. As automações pertencem ao ChatGPT e estão descritas em `configuracao/automacao_*.json`.

## Prioridades e critérios

A prioridade recente é a Contabilidade Express de 2025. Ler as regras completas do contexto funcional. Manter o isolamento por empresa/projeto e as correções manuais. Verificar o plano de contas guardado antes de alterar classificações: há uma diferença documentada entre o plano provisório inicial e os exemplos ShakeHands indicados pelo Carlos.

Distinguir requisitos, implementação no código, testes e verificação de produção. Não apresentar fixtures como movimentos reais. A entrega deste pacote não representa publicação de alterações nem envio de mensagens/candidaturas.

Se forem criados ficheiros locais com credenciais ou cópias de dados, excluí-los do versionamento antes de novos commits. O `.gitignore` original é limitado e foi preservado como parte do snapshot.

