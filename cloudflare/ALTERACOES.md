# Alterações ao Worker publicado

Base: código do Worker `trennlux-escritorio` em produção a 03.12.2026 (versão de 09:30 UTC), lido diretamente da Cloudflare.

## 09.12.2026 — Escritório: Face ID no telemóvel, palavra-passe no computador
- Pedido do Carlos: no telemóvel só Face ID; no computador só uma palavra-passe, sem e-mail. A página /entrar mostra «Entrar com Face ID» (se o aparelho tiver) e o campo da palavra-passe; o código por e-mail sai da página.
- Palavra-passe (antes «código fixo»): 6 a 64 caracteres (pedido do Carlos: 6 chega), guardada só em PBKDF2; entra-se sem e-mail (procura-se em cada ALLOWED_EMAILS). Máx. 10 tentativas por IP e 30 no total em 15 minutos.
- Volta a ser preciso entrar: sem sessão do Access nem da entrada própria, o Escritório leva a /entrar (a 07.12 entrava sem nada e só o Access protegia). Enquanto o Access estiver ligado, nada muda para o Carlos.
- Ativa-se com a sessão do Access (em /entrar: «Ativar Face ID» e «Criar ou mudar a palavra-passe»); depois apaga-se a aplicação do Access.
- Teste: `testes/entrada/e2e.cjs`.

## 09.12.2026 — Marisa: logótipo grande ao centro (igual à Flávia)
- Pedido do Carlos: no topo da página pública da Marisa fica só o logótipo grande ao centro, sem o título «Marcar tratamento» nem a morada (a morada continua em «Onde estamos»). Campo `logoCentro` na ficha.

## 09.12.2026 — Apps de iPhone da Marisa e da Flávia (App Store)
- Projetos Capacitor em `mobile/marisa` (`ch.taskio.marisa`) e `mobile/flavia` (`ch.taskio.flavia`), a partir da My Sauberlux; GitHub Action «Apps de iPhone dos salões» (compila sem assinatura em cada alteração; TestFlight à mão). Dossier: `docs/APP_STORE_SALOES.md`.
- Dentro da app (`salonNativeUI`): Face ID nativo a cada abertura da caixa, avisos nativos da Apple sem botões (token em `/salao/avisos` como `apns:<bundle>:<token>`), bolinha apagada; sem «Instale a app» na página pública.
- Envio APNs pelo Worker (`salonApnsSend`), com os segredos APNS_KEY, APNS_KEY_ID, APNS_TEAM_ID (sem eles, só seguem os avisos Web).
- `/salao/privacidade` da Marisa (PT, `?l=de` DE); a da Flávia é a que já existia (`salonPrivacidade`). Link no rodapé.
- Conta da revisão da Apple: segredo SALAO_REVISAO_CODIGO abre a caixa de demonstração `revisao-<nome>` (dados fictícios, sem contabilidade).
- Testes: `testes/salao/avisos.mjs` (também APNs e privacidade) e `testes/salao/loja.mjs` (capturas 1320×2868 e parte nativa simulada).

## 09.12.2026 — Marisa: abertura sempre (também ao atualizar no computador)
- Pedido do Carlos: a abertura das pétalas (#ab) aparece sempre que a app abre e a cada atualização da página (antes só 1× por sessão). Mesmas regras da Flávia: volta ao regressar à app depois de 15 s fora, espera se o separador abriu em segundo plano, não repete ao passar da página para a caixa.
- Teste: `node testes/salao/abertura.mjs`.

## 09.12.2026 — Avisos de marcações novas (Marisa e Flávia)
- Pedido do Carlos: quando uma cliente marca online, a dona recebe um aviso no telemóvel («Nova marcação», nome, tratamento, dia e hora). Tocar abre /salao/caixa.
- Sempre ligados, sem botão: na caixa, o primeiro toque pede a licença ao iPhone/Android (obrigatório, só uma vez); depois a inscrição renova-se sozinha.
- Web Push padrão (cifra aes128gcm + VAPID) só com WebCrypto. O par de chaves VAPID é criado pelo Worker e guardado no R2 (`salao/vapid.json`): nada para pôr nas definições. Inscrições em `salao/avisos/<empresa>.json` (máx. 10 aparelhos; os que a Apple/Google dizem 404/410 saem).
- Rotas pela ponte: `/salao/sw.js` (público), `/salao/avisos` (GET chave, POST inscrição; só com sessão da dona).
- Teste: `node testes/salao/avisos.mjs` (decifra o aviso como o telemóvel e verifica a assinatura).
## 09.12.2026 — Marisa: Início sem o botão grande (igual à Flávia)
- Pedido do Carlos: «Início | Marcar» ficam no topo; sai o botão grande «Marcar tratamento» do Início. A pílula «Marcar» aparece ao descer, depois dos separadores. Campo `semBotao` na ficha.
- Teste: `node testes/salao/sembotao.mjs`.

## 09.12.2026 — Flávia: topo só com o logótipo, textos novos

- Topo da página pública: logótipo grande ao centro, sem título nem morada (escolha do Carlos); sem o botão grande «Marcar tratamento» no Início (ficam o separador «Marcar» e a pílula ao descer, que agora aparece depois dos separadores).
- Apresentação nova em PT/DE (o que ela faz, onde, feito por ela). Campo `titulo` na ficha (fica no título da página para leitores de ecrã).

## 09.12.2026 — Flávia: claro por defeito, abertura ao recarregar, página de privacidade

- A app da Flávia abre sempre em claro (página, entrada e caixa), mesmo com o telemóvel em escuro; o escuro só se ela o escolher no ☀ (fica guardado). Campo `temaDef` na ficha; a Marisa não muda.
- Recarregar a página mostra sempre a abertura, também quando se veio de outra página dela.
- `/salao/privacidade`: política de privacidade em DE/PT para a App Store, com ligação no rodapé.

## 09.12.2026 — Flávia: abertura também no computador

- Separador aberto em segundo plano: a abertura espera até a página estar à vista (antes corria escondida e acabava antes de se ver).
- Voltar à página com «Atrás» (página reposta da memória do browser): a abertura corre outra vez.
- `testes/salao/percurso.mjs` testa também Chrome e Edge no computador.

## 08.12.2026 — Flávia: revisão completa antes da apresentação

- Tirada a caixa de diagnóstico (já não aparece com 5 toques no logótipo nem com `?diag`); a abertura deixa de guardar o registo `diaglog`.
- Entrada da dona (`/salao/caixa` sem sessão) com a cara da Flávia (`salonAppLogin`): areia #ecdac7 e preto #040301, logótipo FP, PT/DE, claro/escuro igual à página, «Voltar à página». Sem nada de Taskio azul. O botão «Entrar com Face ID» só aparece no telemóvel onde foi ativado. A Marisa (`propria`) fica com a entrada de antes.
- A língua escolhida na página fica guardada no telemóvel (`lingua`), e a entrada da dona abre na mesma língua.
- Corrigido: depois de escolher um tratamento e voltar ao Início, a barra «Total a pagar» ficava por cima da página e «Ver avaliações» não levava às avaliações.
- Novo teste `testes/salao/percurso.mjs`: percurso completo num telemóvel limpo (claro/escuro × PT/DE), com uma captura por ecrã.

## 08.12.2026 — Marisa: revisão de A a Z (sem Taskio na parte dela)
- Roda dentada → entrada com código: página com o logótipo «Ouro clássico» e as cores dela (claro/escuro), «Entrada da Marisa»; já não aparece o Taskio.
- Caixa (app única): sem o ecrã Taskio ao abrir (só marcas próprias com app; as pétalas mantêm-se).
- Recibo com o logótipo novo (imagem em `reciboImg`), em vez do lótus antigo.
- «Pedidos novos»: botão «Confirmar» legível no escuro; «Por confirmar» numa linha; Clientes sem a frase repetida; link da «Marcação online» passa a `/salao` (a página pública).

## 08.12.2026 — Marisa: app única (como a da Flávia), com as cores «Ouro clássico»

- `marisa.taskio.ch` passa a ter marca (`salonBrands`, `propria:true`): `/salao` é a página pública (Início | Marcar), instalável, com as pétalas dela a abrir; a parte dela fica em `/salao/caixa` (roda dentada, Face ID ou código, «Bom dia, Marisa», ★ A minha página com fotos e avaliações).
- `propria`: as páginas dela já são a base; só se acrescenta o que falta (sem trocar logótipo, nomes nem cores, sem a abertura FP).
- Contactos só aparecem quando existem (telefone, e-mail, Instagram ainda em branco); galeria e nota das avaliações escondidas enquanto estão vazias; o horário da página pública vem do que ela guardou em «Marcação online».
- Corrigido: na marcação, as regras da entrada animada estavam dentro do `<style id="tes">`, o que desligava o modo escuro da Flávia na página pública e a entrada da Marisa no modo claro.
- Avaliações sem nenhum mês já não deixam uma vírgula a mais no código da página.

## 07.12.2026 (noite) — Currículo legível no modo escuro, com efeito de vidro
- As zonas claras do ecrã do currículo («Tem um currículo antigo?», resultado da importação, cliente escolhido, avisos, carta escolhida) ficam claras em qualquer tema, agora em **vidro** (translúcido com desfoque e brilho), sempre com **letras escuras**; no modo escuro os cartões ficam em vidro escuro neutro e por detrás há uma luz suave numa só cor, o dourado Trennlux (a versão com manchas de várias cores esteve no ar uns minutos e o Carlos não gostou). Pedido do Carlos: não pôr tudo escuro e não usar verde (o resultado da importação e a frase «guardado sozinho» deixaram de ser verdes).
- Testado localmente nos modos claro e escuro: `testes/curriculo/e2e.cjs` (15) e `importar.cjs` (29), sem erros.

## 07.12.2026 (fim da manhã) — Currículo: acabamentos pedidos pelo Carlos
- Saiu a frase do topo («Preenche em português…») e o link «← RAV Assist». No lugar, botão **«Fechar e gravar»**: grava sempre, sem perguntar (rascunho e, com nome, apelido e telefone, o currículo em PDF na ficha) e volta à ficha do cliente.
- Carta para uma empresa: **«Dirigida a» Firma / Frau / Herr / nada**. Só com Frau ou Herr aparece o apelido da pessoa e a carta é dirigida a ela; com Firma ou nada, «Sehr geehrte Damen und Herren».
- Testado localmente: `testes/curriculo/e2e.cjs` (15) e `importar.cjs` (29), sem erros.

## 05.12.2026 — Pacote do mês RAV completo
- Para cada candidatura, o PDF junta agora o Inserat **e a cópia do e-mail enviado** (de/para, data, assunto, anexos e texto).
- Inserat em imagem (JPG/PNG) ou texto também entra; sem ficheiro, entra uma página com os dados do anúncio e o link (e fica assinalado no e-mail).
- Formulário: Pensum marcado também a partir do cargo («100%», «80–100%»); o nome da empresa já não aparece repetido na morada.
- Publicado a 07.12.2026, juntamente com o Novo currículo.

## 07.12.2026 (tarde) — Currículo: importar currículo antigo, guardar sozinho, carta espontânea
- Passo 1 tem **«Importar currículo antigo»**: PDF, scan ou foto (até 4 páginas). O texto dos PDF é lido no servidor; scans e fotos são lidos pela **IA da Cloudflare (Workers AI)**. Os dados entram no formulário: o que já estava preenchido fica, e as diferenças aparecem numa lista com «Usar o do currículo antigo». Empregos, formações e línguas repetidos não entram duas vezes. Depois acrescentam-se as empresas novas no passo 5.
- `wrangler.toml`: nova ligação `[ai] binding = "AI"` (só acrescentada; nada do que existia mudou).
- O currículo e a carta **guardam-se sozinhos na ficha do cliente** quando se vê, imprime, envia ou descarrega o PDF. Sem pergunta, também para pessoas novas (cliente criado no Escritório). O mesmo PDF não se repete; uma versão nova substitui a anterior nos documentos do RAV Assist. O botão «Guardar na ficha» saiu.
- Carta de apresentação: escolha **«Para uma empresa»** ou **«Espontânea, sem empresa»** (só localidade e data, «Spontanbewerbung als …», «Sehr geehrte Damen und Herren»).
- Formulário mais arrumado: barra com os 10 passos sempre visível, dados pessoais em blocos (Identificação, Morada e contactos, Foto, Situação na Suíça e família), perguntas que só aparecem quando fazem sentido (categoria da carta, idades dos filhos, data de disponibilidade), cada emprego/formação numerado, botões de saída maiores.
- Testado localmente (R2, Access e IA simulados): `testes/curriculo/e2e.cjs` e `importar.cjs`, sem erros na consola.

## 07.12.2026 — RAV Assist: Novo currículo e carta de apresentação
- Botão «Novo currículo» na lista do RAV Assist e na ficha de cada cliente; ecrã novo em `/escritorio/rav/curriculo` (mesmo cabeçalho e menu).
- Procura o cliente (RAV Assist e Escritório) e preenche os dados que já existem. Campos: tratamento, nome, apelido, morada, data de nascimento, telefone, e-mail, nacionalidade, autorização, estado civil, carta de condução e categoria, filhos menores, na Suíça desde; foto tipo passe (corte automático 35 × 45 mm).
- Texto de personalidade em alemão escrito automaticamente (área de trabalho + qualidades escolhidas), editável. Experiência e formação com «+ Acrescentar», ordenadas da mais recente para a mais antiga. Línguas. Referências: «Referenzen auf Anfrage» (por defeito), escritas ou sem secção.
- 6 modelos modernos em duas colunas (Rosé, Salbei, Lavendel; Marine, Anthrazit, Petrol): ícones, mais espaço entre os dados, linha do tempo, foto redonda/arredondada, pontos de nível nas línguas, qualidades em etiquetas. Cada modelo aceita outra cor (12 cores ou cor livre). Nenhuma cor nem forma chega à borda da folha (margem de impressão de 10 mm). PDF a cores gerado no navegador (pdf-lib), em alemão com ortografia suíça.
- Carta de apresentação (Bewerbungsschreiben) no mesmo estilo, texto automático para a área e função escolhidas, editável.
- Ver, imprimir, WhatsApp (partilha com o PDF no telemóvel; no computador descarrega e abre a conversa), e-mail pelo Resend (com o currículo junto à carta) e guardar na ficha: documentos do RAV Assist (para anexar às candidaturas) ou, sem ficha RAV, documentos do Escritório. Pessoa nova: cria o cliente no Escritório com o n.º seguinte.
- Rascunho por cliente em `cv/<cliente>.json`.
- Testado localmente com R2 simulado (`testes/curriculo`); o teste do salão continua a passar.

## 07.12.2026 — App do salão: visual escuro em vidro
- `/salao` passa a ter fundo preto e grafite com brilhos dourados suaves, cartões e barra de separadores em vidro fosco (desfoque), e dourado do logotipo (#9c8a2e / #cbb45a) só nos destaques: botões principais, escolhas marcadas, somas e separador ativo.
- Movimentos e Agenda ficam dentro de cartões de vidro; a lista de clientes fica num quadro interior. Barra do telefone e ecrã de arranque da app instalada passam a preto (#0d0d0f).
- Sem mudanças de funcionamento. Teste `testes/salao` passou por inteiro (39 verificações, sem erros de JavaScript).

## 07.12.2026 — App do salão: entrada Taskio e ajustes
- Ao abrir `/salao` aparece primeiro o ecrã Taskio (logotipo e azuis Taskio, «Kosmetik by Marisa» por baixo) durante cerca de 1,4 s; tocar salta. Depois entra a app normal. Barra do telefone e arranque da app instalada passam ao azul Taskio (#0f2e50).
- Cabeçalho maior e logotipo da Marisa mais luminoso (dourado em degradê com brilho).
- «Paguei»: a despesa escolhe-se numa barra (lista pendente); «Outra despesa» abre o campo «Que despesa é?», obrigatório, que vai para a descrição.
- «Dinheiro» vem sempre escolhido por defeito, em «Como pagou a cliente» e em «Paguei com», e volta a Dinheiro depois de cada registo.
- Teste `testes/salao`: novas verificações para Dinheiro por defeito e «Outra despesa»; espera pela empresa escolhida depois de «Empresa criada» (corrida no teste). Tudo `ok`.
- Ícone da app (telemóvel, ecrã principal, separador do navegador): ícone Taskio azul (dois quadrados azuis sobre azul-marinho), em vez do lótus. Endereços com `?v=taskio` para o telemóvel notar a mudança.
- Nome da app (por baixo do ícone e no título): «Marisa Kosmetik». O ecrã de entrada diz «taskio» e, por baixo, «Marisa Kosmetik». Dentro da app tudo continua com as cores da Marisa.

## 07.12.2026 — App do salão: endereço próprio Taskio (marisa.taskio.ch)

- O DNS de taskio.ch fica na Hostpoint. O endereço marisa.taskio.ch aponta (CNAME) para o Taskio no Render; o `proxy.ts` do Taskio só deixa passar /salao e chama este Worker com um «service token» do Cloudflare Access.
- Pedidos que chegam com esse token (sem e-mail) e com `X-Salao-Host` conhecido (`SALON_HOSTS`, por defeito marisa.taskio.ch) entram pela ponte: a cliente entra com um código pessoal e fica ligada (cookie `salao_k`, só /salao, 400 dias).
- /escritorio/salao: «Criar código de acesso» (mostra o código e o link uma só vez; guarda-se só o SHA-256, até 5) e «Anular códigos». «Guardar» mantém os códigos.
- Teste: `testes/salao/ponte.cjs` (19 verificações, com o Taskio em next dev e o Access simulado).

## 07.12.2026 — Apps de clientes em nome.taskio.ch

- Qualquer `<nome>.taskio.ch` (exceto nomes reservados como www, app, my) entra pela ponte. Em /escritorio/salao cada empresa ligada tem o campo «Endereço da app» (ex.: marisa); o código de acesso só vale nesse endereço. Criar código exige o endereço guardado.
- Com o registo `*.taskio.ch` na Hostpoint, uma cliente nova cria-se só aqui, sem mexer em domínios. Teste: `testes/salao/ponte.cjs` (24 verificações).

## 07.12.2026 — Ponte Taskio sem passos no Access

- Novo Worker `taskio-ponte` (pasta `ponte/`, publicado pelo mesmo workflow): entrada pública só para /salao, aceita apenas pedidos assinados pelo Taskio (Ed25519) e passa-os ao Worker do escritório por service binding. O escritório volta a verificar a assinatura (`PONTE_PUBLIC_KEY` em wrangler.toml; a chave privada só existe no Render, `SALAO_PONTE_CHAVE`).
- O caminho com service token do Access continua a funcionar, mas deixa de ser preciso.

## 07.12.2026 — App do salão: listas largas e despesas aprendidas

- Tratamentos, despesas e tratamento da marcação abrem numa folha a toda a largura (estilo vidro), cada serviço numa só linha com o preço à direita, agrupados por categoria. O menu nativo continua por baixo (mesma lógica).
- Despesas escritas em «Outra despesa» passam a aparecer em «As suas despesas» (as 15 mais recentes, sem repetidas); escolhê-las não pede para escrever outra vez. Sem lembretes.

## 07.12.2026 — Marisa pronta sem passos do Carlos

- Arranque único (`salonSeed`): cria «Kosmetik by Marisa» (Kalkbreitestrasse 42, 8003 Zürich) nos clientes e na Contabilidade, liga-a à app com marisa.taskio.ch e um código de 6 números (só o SHA-256 no código). Corre no primeiro pedido ao escritório ou à app; não duplica.
- Códigos de 6 números aceites; no máximo 10 tentativas erradas por 15 minutos em cada endereço. Teste: `testes/salao/arranque.mjs`.

## 07.12.2026 — App do salão: a cliente muda o código

- Só pelo endereço Taskio: ligação «Mudar código de acesso» no fim da app (pede o atual e o novo duas vezes; recusa códigos fáceis como 123456 ou 111111). O novo substitui os outros; os outros aparelhos voltam a pedir o código. O escritório continua a poder criar um código novo.

## 07.12.2026 — App do salão: faturas, aviso uma só vez, mais vida, nome

- Botões de escolha (forma de pagamento, o quê, paguei com) em grelha 2×2, todos do mesmo tamanho, com ícone.
- Aviso de partilha com o contabilista: depois de «Percebi» fica guardado no servidor (`avisoVisto` no estado da empresa) e não volta, nem noutro telemóvel nem depois de atualizações.
- Despesas (exceto renda): fatura ou recibo opcional, «Tirar foto» ou «Ficheiro» (JPEG/PNG/WebP/PDF, máx. 8 MB; fotos reduzidas no telemóvel). Também se junta depois, em Movimentos («Juntar fatura» / «Ver fatura»). Guardada no R2 em `salao/<empresa>/docs/<id>`; `/salao/doc?id=` (e `?empresa=` no escritório). Na Contabilidade Express a linha mostra «Fatura enviada pela cliente».
- Visual com mais vida, mesmas cores: vidro mais marcado com borda dourada, luz dourada que se move devagar no fundo, botão «Guardar» com brilho e confirmação animada, cartões a entrar suavemente (desligado com «reduzir movimento»).
- Nome corrigido para «Marisa Kosmetikerin» (app no ecrã, entrada, empresa). A empresa já criada como «Kosmetik by Marisa» é renomeada uma vez (`salonSeedRename`). O logotipo não muda. Testes: `ponte.cjs`, `arranque.mjs`, `nome.mjs` (SEED=1 NOME_ANTIGO=1).

## 07.12.2026 — App do salão: últimos ajustes do cabeçalho e da lista

- Sem «Guardado» no cabeçalho (só aparece texto se faltar a ligação); logotipo maior no telemóvel; mais espaço entre o valor e «Recibo»/«Ver fatura» nos registos de hoje.
- Recibo: ao escrever o nome aparecem as clientes guardadas (mesma lista das marcações) e os contactos preenchem-se; uma cliente nova fica na lista ao enviar o recibo, se tiver o visto de consentimento.

## 07.12.2026 — Ícone da app com «taskio»

- O ícone da app (ecrã do telemóvel, favicon, manifest) tem os dois quadrados mais pequenos e a palavra «taskio» por baixo («task» branco, «io» azul-claro). Endereços do ícone com `?v=taskio2` para o telemóvel ir buscar o novo.

## 07.12.2026 — App do salão: marcação online

- Página pública `<nome>.taskio.ch/salao/marcar` (sem código, PT/DE, cores da Marisa): tratamento → dia → hora livre → nome, telemóvel e consentimento. Só mostra horas livres (nunca nomes). Campo escondido contra robôs; no máximo 10 pedidos por hora por endereço.
- Cada tratamento tem duração (valores habituais; a Marisa muda em «Marcação online → Duração de cada tratamento»). Horário de abertura editável (por defeito ter–sex 9:00–18:30, sáb 9:00–14:00). «Aceitar pedidos online» liga/desliga a página.
- Pedidos ficam na agenda como «Por confirmar» (ocupam a hora) e aparecem em «Pedidos novos»: Confirmar (guarda a cliente e abre o WhatsApp com a confirmação) ou Recusar (abre o WhatsApp a propor outra hora).
- Agenda mostra hora de início e fim; nova marcação tem duração e avisa se sobrepõe outra.
- Testes em `testes/salao/ponte.cjs` (ajustado também ao Registar que abre com Entradas/Saídas).

## 07.12.2026 — Aspeto por empresa; app da Flávia Pereira (FP Aesthetic)

- `salonBrands` (por endereço): nome, logótipo, morada, cores, serviços e recibo de cada cliente. Sem entrada, a página é a de sempre: a Marisa fica exatamente igual (o teste compara com a versão anterior).
- FP Aesthetic, Wetzikon, em flaviapereira.taskio.ch: as cores e o logótipo da página Setmore dela (areia #e8dac9, creme #ede3ce, preto; monograma FP em Bodoni Moda, «FLÁVIA PEREIRA — AESTHETICS» espaçado), tema claro; 38 serviços da Setmore em 8 categorias.
- Arranque `salonSeedFlavia`: cria «Flávia Pereira Aesthetic» nos clientes e na Contabilidade, liga-a a flaviapereira.taskio.ch com um código de 6 números (só o SHA-256). Teste: `testes/salao/aspeto.mjs`.
- Separador «Avaliações» só na app da Flávia: nota 5,0, estrelas por número e as 10 avaliações da Setmore (cópia fixa de 07.12.2026, não se atualiza sozinha).
- Marcação online da Flávia (flaviapereira.taskio.ch/salao/marcar): o aspeto dela, os serviços dela com as durações e o horário da Setmore (seg/qua 8:30–12, ter/qui/sex 9–19, sáb 8:30–15:30). A da Marisa fica igual.

## 07.12.2026 — Ícone «taskio» para as clientes novas

- A app da Flávia instalada no iPhone mostrava o ícone com «Marisa». Todas as apps (Marisa incluída, escolha do Carlos a 08.12) têm agora o ícone Taskio com «taskio» («io» azul-claro); o nome fica por baixo do ícone. Endereços do ícone com `?v=taskio5` (Marisa) e `?v=flavia4` (é preciso apagar e voltar a pôr o ícone no ecrã).

## 08.12.2026 — Marcação online da Flávia com as avaliações

- Em flaviapereira.taskio.ch/salao/marcar: resumo «★★★★★ 5,0 · 10 avaliações» por baixo do cabeçalho e, depois da lista de tratamentos, as avaliações (nota, estrelas por número, textos), em PT/DE. Só no passo 1. A Marisa não tem avaliações e fica igual.

## 08.12.2026 — Avaliações novas das clientes (Flávia)

- Na marcação online, «Deixar avaliação»: estrelas (1–5), nome e comentário (PT/DE). Fica «nova» até a Flávia tocar em «Publicar» no separador Avaliações da app (ou «Apagar»); só as publicadas aparecem às clientes, junto às 10 da Setmore, e a nota e as barras contam com todas. Máx. 5 por hora e 30 por publicar. `POST/GET /salao/marcar/avaliar`; na app `col:'avaliacao'` (pub/del). Teste: `testes/salao/aspeto.mjs`.

## 08.12.2026 — Flávia: mini site, calendário do mês (Flávia e Marisa) e claro/escuro
- Página pública da Flávia (/salao/marcar) abre com a informação dela (apresentação, avaliações, tratamentos, contactos, horário, onde estamos) e o botão «Marcar tratamento» sempre visível; separadores Início | Marcar; grupos de tratamentos bem destacados.
- Marcação (Flávia e Marisa): calendário do mês, horas em 2 colunas e barra fixa com o total, como na Setmore (pedido do Carlos).
- Claro/escuro (pedido do Carlos, o mesmo sistema da app da Marisa): botão ☀ no canto, segue o modo do telemóvel até se tocar, depois fica guardado no aparelho. Flávia: claro = areia/creme da Setmore; escuro = preto e areia do logótipo (app interna e página pública). Marcação da Marisa: escuro como estava, claro «Marfim». A app interna da Marisa não muda aqui (o claro/escuro dela está no PR 22).
- Teste: `testes/salao/aspeto.mjs` (46 verificações).

## 08.12.2026 — Flávia: uma só app (página pública + caixa escondida com Face ID)
- flaviapereira.taskio.ch/salao abre sempre na página pública dela (informação, avaliações, marcação) e é instalável no telemóvel (manifest e ícone; convite discreto com instruções para o iPhone, «Agora não» fica guardado). /salao/marcar continua a funcionar.
- Entrada escondida: dedo 2 s no logótipo FP → Face ID (passkey/WebAuthn) → caixa em /salao/caixa. Sem Face ID ativo, abre a entrada discreta com o código. Dentro da caixa, tocar no logótipo volta à página pública; convite «Ativar Face ID» neste telemóvel.
- Com Face ID ativo, o código guardado no aparelho já não abre a caixa: é preciso Face ID ou escrever o código (sessão de 1 hora, prolonga-se enquanto ela usa). Guarda-se só a chave pública (até 5 aparelhos) em salao/config.json; desafios e sessões no R2 (salao/desafios, salao/sessoes). No máximo 10 falhas por 15 minutos.
- Só para empresas com `app:true` (Flávia). A Marisa não muda.
- Teste: `testes/salao/aspeto.mjs` (inclui autenticador virtual do Chromium); `testes/salao/servidor.mjs` passa vários Set-Cookie.

## 08.12.2026 — Flávia: botões mais suaves no modo claro
- Pedido do Carlos: no modo claro os botões e as escolhas marcadas (Marcar tratamento, Início/Marcar, PT/DE, dia e hora, separador ativo da caixa) deixam de ser pretos e passam a areia em degradê com letras escuras. O modo escuro fica igual. Teste `testes/salao/aspeto.mjs` ok.

## 08.12.2026 — Flávia: cor exata do logótipo, galeria de trabalhos e abertura
- Cores tiradas da capa Setmore (pedido do Carlos «respeita na íntegra a cor do logo»): fundo areia #ecdac7 (liso, como o logótipo) e preto do FP #040301; no escuro, preto #040301 com o FP em areia.
- Mini site: galeria «Trabalhos» com 6 fotos da Setmore (pestanas, antes e depois de sobrancelhas), recortadas sem a interface do telemóvel; tocar abre a foto em grande. Servidas em /salao/fotos/<nome>.jpg só em flaviapereira.taskio.ch.
- Abertura (primeira vez em cada dia, ~3,5 s com o logótipo parado 1 s no fim, tocar salta, sem animação se o telemóvel pedir menos movimento): o FP desenha-se à mão, depois «FLÁVIA PEREIRA» letra a letra e «AESTHETICS». Na caixa, a Flávia é recebida com «Bom dia, Flávia» e o resumo das marcações de hoje.
- Correção: no horário, domingo mostrava o aviso da marcação fechada em vez de «Fechado».
- Teste `testes/salao/aspeto.mjs` ok.
- Botões e escolhas marcadas do modo claro em castanho (degradê #9c846f → #7d6755, letras creme), a pedido do Carlos («muito amarelados»).
- Entrada da dona passa a ser uma roda dentada discreta no canto (ao lado do ☀), em vez do dedo 2 s no logótipo (pedido do Carlos). Face ID; sem Face ID ativo, a entrada com o código.
- Avaliações: «Deixar avaliação» passa para o fim da lista, discreto (pedido do Carlos).

## 08.12.2026 — Flávia: «A minha página» com fotos, sem legendas, abertura sempre
- Caixa: o separador «Avaliações» sai da barra (pedido do Carlos). Um botão ★ no canto (com o número de avaliações novas) abre «A minha página»: aprovar avaliações e **acrescentar/apagar fotos de trabalhos** (do telemóvel, reduzidas a 1600 px). As fotos dela aparecem primeiro na galeria «Trabalhos» das clientes. Guardadas no R2 em salao/<empresa>/fotos/, lista em st.fotos (máx. 60); públicas em /salao/fotos/f….jpg só no endereço dela.
- Galeria sem legendas (pedido do Carlos).
- Abertura animada sempre que se abre a app (não só a primeira vez do dia); ao voltar da caixa na mesma sessão não se repete.
- Teste `testes/salao/aspeto.mjs` ok (foto-teste.jpg para o envio de fotos).

## 08.12.2026 — Marisa: logótipo «Ouro clássico», claro/escuro e entrada animada
- Logótipo novo em ouro quente (lótus com nervuras, «KOSMETIK» em Cinzel, «by Marisa» manuscrito dourado) no cabeçalho da app e da marcação online.
- App da Marisa: modo claro (creme e ouro) e escuro (preto/castanho, sem vidro), segue o aparelho, botão ☀ para trocar (localStorage «tema»). Separadores largos no computador.
- Entrada animada (só marisa.taskio.ch, 1× por sessão): três pétalas douradas chegam de lados diferentes e juntam-se no lótus, brilho, «KOSMETIK» a apertar e «by Marisa» a escrever-se. Fica 1 s parado no fim (pedido do Carlos). Toque para saltar; respeita «reduzir movimento».
- Tudo isto fica entre marcadores `so-marisa` e é retirado nas páginas de outras empresas (salonBrandPage / salonBookPageFor). Teste `testes/salao/aspeto.mjs` ok.

## 08.12.2026 — Flávia: botões dos tratamentos arrumados
- Página pública: os botões de «Tratamentos» passam a grelha de 2 colunas, todos com a mesma largura e altura e texto centrado (pedido do Carlos «organiza estes botões»). Só a Flávia tem esta secção.

## 08.12.2026 — Flávia: abertura mesmo sempre
- A abertura deixou de depender da sessão: passa sempre que a página da app carrega e também ao voltar à app depois de 15 s fora (no iPhone a app instalada fica em segundo plano e não recarrega, por isso não aparecia). Não passa ao voltar da caixa pelo logótipo. Já não é desligada pelo «reduzir movimento» do telemóvel (pedido do Carlos: sempre). Tocar continua a saltar.

## 08.12.2026 — Flávia: entrada em telemóveis novos
- Roda dentada: só tenta o Face ID num telemóvel onde ele já foi ativado (fica marcado nesse aparelho); nos outros vai logo para a página do código. Antes, num telemóvel novo o Safari podia mostrar a janela de «outro dispositivo» ou ficar parado.
- Entrada com o código: um pedido sem Origin (ou «null») já não é recusado; recusa só de outro site, e mostra a página do código com aviso em vez de uma página em branco.
- Página do código: o botão «Entrar com Face ID» só aparece no telemóvel onde o Face ID foi ativado; nos outros só o código.
- Teste: telemóvel limpo → roda dentada → código escrito → caixa.

## 08.12.2026 — Ícones próprios da Flávia e da Marisa
- Nova regra do Carlos: cada cliente com a sua imagem (a caminho da App Store). O ícone do ecrã principal e do manifest deixa de ser «taskio»: Flávia = versão C (FP + AESTHETICS sobre a areia #ecdac7), Marisa = versão A (lótus e «KOSMETIK by Marisa» em ouro sobre preto). PNG sem transparência em `salonIconCliente`; cor do manifest a de cada uma. Endereços com versão nova (icone6, flavia5, marisa-app2) para o iPhone apanhar o ícone novo.

## 08.12.2026 — Flávia: alemão completo, botão de baixo em pílula, diagnóstico na app instalada
- DE: grupos e os 38 tratamentos com nome alemão (`de` na ficha da Flávia; a chave da marcação continua a ser o nome português). As avaliações ficam como as clientes as escreveram.
- Botão fixo «Marcar tratamento»: pílula flutuante centrada acima da barra do iPhone, só aparece depois de passar o botão grande.
- Recibos da Flávia: no cabeçalho só «Wetzikon – 079 817 99 53» (sem a morada do ateliê, pedido do Carlos).
- Diagnóstico: além de `?diag`, 5 toques seguidos no logótipo mostram a caixa (serve na app instalada); guarda as últimas aberturas.

## 09.12.2026 — Flávia e Marisa: só «Marcar» no topo, telefone com ícones
- Página pública: o separador «Início» sai; fica só «Marcar» (largura toda). Tocar no logótipo volta ao Início (pedido do Carlos: o objetivo é marcarem online).
- Contactos: o número numa linha, com dois quadradinhos de cantos redondos à frente, um para ligar e outro para o WhatsApp (em vez das duas linhas «☎ número» e «WhatsApp»). A Marisa ainda não tem número, por isso lá não aparece.
- Teste `testes/salao/contactos.mjs` ok (Flávia claro/escuro, Marisa claro/escuro).
- Flávia: abertura nova — um risco começa no canto de cima, à esquerda, do F e desenha o F e depois o P a velocidade constante, como uma caneta (contornos da Bodoni Moda 500); no fim o FP enche-se e aparecem o nome e «AESTHETICS» (~4,5 s). Pedido do Carlos.

## 09.12.2026 — Marisa abre sempre no escuro
- A app e a página da Marisa abrem no modo escuro, mesmo com o telemóvel em claro; o claro só se ela o escolher no ☀ (pedido do Carlos). temaDef:'escuro' também nas marcas próprias (salonTemaDefPropria). Endereços com versão nova (marisa-app3).
- Marisa: contactos iguais aos da Flávia — telemóvel +41 76 570 23 03 com os ícones de ligar e WhatsApp, e Instagram @marisaferreira_kosmetikerin (marisa-app5).
- Marisa: títulos «Tratamentos», «Contactos», etc. na mesma letra da Flávia (Bodoni Moda 500, 22 px), em dourado (pedido do Carlos; marisa-app6).
- Marisa abre SEMPRE no escuro (09.12.2026): a escolha do ☀ fica só na sessão (sessionStorage «tema-escuro»), não no telemóvel; o «claro» que estava guardado deixa de contar (marisa-app7).
- Entrada da dona (Flávia/Marisa): o título «Entrada reservada» aparecia duas vezes (h1 repetido). Corrigido (09.12.2026).
- Roda dentada mais rápida (09.12.2026, Carlos): reage logo ao toque (gira), navega no «pointerdown» quando não há Face ID e a caixa é aquecida em segundo plano depois de a página abrir. Teste local: ~0,35 s até à entrada.
## 12.12.2026 — RAV Assist: anúncio original para o conselheiro do RAV
- Pedido do Carlos: no PDF, cada candidatura mostra o anúncio como no portal (empresa e logótipo, título, data de publicação, contrato, Pensum, local, salário, descrição completa), em vez de «Inserat original por confirmar».
- Ao gravar uma candidatura com o link do anúncio, o Worker lê o anúncio no portal (dados JobPosting que jobs.ch, jobup.ch, LinkedIn, Indeed… publicam para o Google; Job-Room pelo registo oficial) e guarda-o em `files/` (`adCapture`, JSON com logótipo). Só preenche dados ainda vazios da candidatura (data de publicação, Pensum, e-mail). A procura diária também guarda os que faltarem.
- Página do anúncio em PDF (`adInseratPdf`, pdf-lib): logótipo ou iniciais, empresa, título, «Veröffentlicht am», caixas Vertragsart/Pensum/Arbeitsort/Anstellung/Lohn…, Beschreibung com títulos e pontos; rodapé com portal, data em que foi guardado e link.
- Usada no PDF da ficha (individual e por semana/mês) e no pacote do mês. Capturas carregadas em «Arquivar anúncio» continuam a valer quando não há anúncio lido.
- Ficha → Candidaturas: botão «Anúncio para o RAV (PDF)»; se o portal não deixar ler (ex.: LinkedIn), aparece o aviso e o botão tenta outra vez.
- Testado localmente com portais e R2 simulados (`testes/anuncio`).
- Formulário 716.007 do pacote: o que falta na candidatura vem do anúncio guardado — morada da empresa (ou local de trabalho), pessoa de contacto, telefone e Pensum (Vollzeit/Teilzeit). Pessoa, telefone, e-mail e morada também são lidos do texto do anúncio e ficam na candidatura (só se estiverem vazios). O «Relatório» no ecrã usa os mesmos dados.

## 12.12.2026 — Documentos: vários ficheiros de uma vez e Explorador
- Documentos › Por identificar: botão «Adicionar documentos» aceita vários ficheiros de uma vez (até 100, 32 MB cada); a lista aparece como no Explorador do Windows: pastas (ano/mês) à esquerda, colunas Nome, Tipo, Data e Tamanho (ordenáveis), pesquisa na pasta e pré-visualização à direita.
- Ficha do cliente: botão «Explorador» (abre os documentos da ficha e do RAV Assist na mesma vista) e «Adicionar documentos» com vários ficheiros; os nomes continuam com o número REDE.
- RAV Assist › Documentos: escolher vários ficheiros de uma vez (mesmo tipo).
- Servidor: nova operação `attachments` (vários anexos de uma vez, com ou sem cliente); guarda o tamanho dos ficheiros novos.
- Teste: testes/documentos/e2e.cjs.

## 12.12.2026 — Identificação automática dos documentos e scanner do pCloud
- O programa lê o texto de cada documento por identificar (PDF com texto; digitalizações em PDF/JPEG/PNG lidas pela IA da Cloudflare) e procura os clientes e as empresas: nome por qualquer ordem, AHV e data de nascimento. Associa sozinho; só fica como sugestão quando o nome serve a mais do que um cliente (pedido do Carlos: «sozinho»). Uma pessoa ganha à empresa (ex.: Lohnabrechnung da Sauberlux → ficha da funcionária).
- Scanner: ligação PRIVADA ao pCloud (OAuth, a pasta não fica pública). O Client ID da app pCloud fica na variável `PCLOUD_CLIENT_ID`; em Documentos, «Ligar ao pCloud» pede autorização e o token fica só no R2 privado (office/pcloud.json), nunca é mostrado. A app do pCloud só tem acesso à sua própria pasta (Applications/…, escolha do Carlos); o scanner grava lá. Essa pasta é lida de 5 em 5 minutos (cron `*/5 * * * *`); os ficheiros novos vão para o R2, são identificados e anexados. Os que já existem (mesmo conteúdo SHA-256) não se duplicam.
- O mesmo horário vai analisando os documentos antigos por identificar (8 de cada vez). Em Documentos: «Identificar automaticamente» faz o mesmo na hora; estado do scanner e «Ir buscar ao scanner agora».
- Teste: testes/documentos/identificar.cjs (pCloud e IA simulados no servidor de teste).

## 12.12.2026 — RAV Assist: envio automático ligado
- Horários ligados em `wrangler.toml` (autorizado pelo Carlos): procura e envio das candidaturas nos dias úteis (`0 7 * * 1-5`) e pacote do mês no último dia (`0 17 28-31 * *`). O scanner do pCloud (`*/5 * * * *`) continua igual.
- Pacote do mês por e-mail desligado (horário `0 17 28-31 * *` retirado): o Carlos descarrega ou imprime no programa.

## 12.12.2026 — Cópia da candidatura para o cliente
- PDF da candidatura: linha «Inserat gefunden am» (data em que o anúncio foi encontrado) ao lado da data real de envio.
- Cada candidatura enviada manda também ao cliente (o e-mail de resposta) uma cópia com o Inserat em PDF (texto só em alemão), para o ter à mão quando a empresa responder. Só pelo Resend; as espontâneas não têm cópia. Se a cópia falhar, a candidatura conta na mesma.

## 12.12.2026 — RAV: nenhuma candidatura fica parada
- Regra do Carlos: o envio é sempre automático e não há desculpas para não enviar. Antes de enviar, o programa completa cada candidatura com o anúncio: anexos (currículo mais recente da ficha e carta, se houver), e-mail de candidatura, morada da empresa (do anúncio; senão pelo nome no registo comercial Zefix; senão a localidade), cargo e percentagem (também do cargo, ex. «80–100%»). Guarda o anúncio em PDF quando ainda não há ficheiro.
- Sem cargo, sem e-mail, sem morada/localidade, sem percentagem ou anúncio já terminado: a candidatura fica «posta de lado» (com o motivo na ficha) e o programa procura logo outro anúncio até à meta da semana. As postas de lado não contam para a meta.
- Procura no Job-Room: só anúncios com e-mail para candidatura. Arquivo dos anúncios do Job-Room sem o limite de 14 dias (só os ainda publicados).
- Envio único a 12.12.2026 às 20:15 (Zurique) com as que ficam prontas; depois disso, dias úteis às 8:00.
- Horário único de 12.12 (20:15) retirado depois de correr.

## 12.12.2026 — RAV: «Envio em verificação» deixa de bloquear
- Quando uma tentativa de envio fica sem confirmação, o programa vê na lista do Resend se o e-mail saiu para aquela empresa: se saiu, regista-o como enviado; se não saiu, envia outra vez.
- Pedidos recusados por excesso de velocidade do Resend (429) ou erro do servidor repetem-se com a mesma chave (o Resend nunca manda duas vezes).
- A tentativa pendente passa a guardar a sua chave e a hora, para se poder repetir em segurança nas 23 h seguintes.
- Pedido do Carlos (20:47): insistir no envio de 10 em 10 minutos até às 23:00; sem confirmação possível, a candidatura presa volta a sair. Resumo só quando sai alguma. Retirar o horário depois.
- 22:33: cópia para o cliente desligada (pedido do Carlos). Envios pelo Resend espaçados (no máximo 2 por segundo), para não serem recusados por excesso de velocidade.

## 12.12.2026 — RAV: meta de 12 candidaturas por mês
- Pedido do Carlos: cada cliente tem de ter 12 candidaturas enviadas por mês (`monthlyGoal`, por defeito 12). Na corrida dos dias úteis, o programa conta as enviadas no mês e as que estão por enviar e reparte o que falta pelos dias úteis que restam: procura no Job-Room tantos anúncios quantos forem precisos nesse dia (antes era 1 por dia até à meta semanal). Anúncios postos de lado são substituídos logo.
- Repetições de 12.12 (`*/5 19-21 12 12 *`) retiradas.
- Regra do Carlos: anúncio que bata a 80% com o perfil serve. Se a procura à risca não chegar, o programa procura outra vez mais largo (cargo parecido, qualquer localidade do cantão).
- Procura larga inclui outros cantões a cerca de 2 h (regra do Carlos: deslocação até 2 h). Toda a Suíça alemã para clientes de cantões de língua alemã.
- Último recurso (regra do Carlos): se mesmo assim faltarem anúncios, o programa faz candidaturas espontâneas a empresas da região com anúncios publicados no Job-Room (e-mail e morada do anúncio).
- Resumo diário para info@trennlux.ch depois de cada corrida: por cliente, enviadas no mês, quantas faltam para 12, o que saiu, o que ficou de lado; aviso «ATENÇÃO» quando a procura do dia não chegou à meta.

## 15.12.2026 — RAV: as candidaturas têm sempre de sair
- A corrida das 8h saiu com 0: a procura só lia a 1.ª página do Job-Room (40 anúncios) e os poucos com e-mail já tinham sido usados.
- Agora lê todos os anúncios da procura, sem limite (pedido do Carlos) por procura, à risca e na procura larga.
- Regra do Carlos: sem anúncios adequados, faz candidaturas espontâneas a empresas do mesmo ramo (primeiro as que anunciam agora, depois as que anunciaram nos últimos 90 dias, na região até 2 h); só no fim outras empresas da região.
- Corrida extra única hoje às 09:47 (cron `47 8 15 12 *`), para enviar as de hoje.
- Testado com o Job-Room real: Reinigung 9 anúncios em 3 corridas; Logística, quando os anúncios acabam, entram espontâneas do mesmo ramo.
- Depois das 8h, o programa repete de minuto a minuto nos dias úteis até às 19h, sem avisos nem e-mails (o Carlos não quer ser avisado, quer a candidatura feita): quem ainda não teve nenhuma candidatura enviada nesse dia volta a ser tratado (procura sem limite e espontâneas do mesmo ramo).
- 09:47 continuou a sair 0 com o mesmo aviso. Mudança: se faltar algum dado na ficha (data de início, áreas em vigor, cantão), a procura já não pára — usa as últimas áreas registadas ou as das candidaturas anteriores e o cantão ZH. O resumo passa a mostrar a linha «PROCURA» de cada pessoa. Corrida extra hoje às 09:56.
- 09:56 não chegou e-mail: a corrida lia páginas a mais de uma vez e não acabava a tempo. Agora lê página a página e pára logo que encontra (1 a 4 pedidos por pessoa, cerca de 1 segundo no teste). Corrida extra às 10:06.
- Anúncio ORIGINAL (regra do Carlos): o programa abre a página verdadeira do anúncio (Worker `trennlux-captura`, navegador da Cloudflare) e guarda a imagem da página em PDF A4, sem nada escrito pelo programa. Usado na ficha («Anúncio para o RAV») e no pacote do mês, antes das cópias antigas. Faz também as candidaturas já enviadas em dezembro (2 por pessoa em cada corrida). Espontâneas: sem anúncio. Se a página não abrir, a candidatura sai na mesma e a captura repete mais tarde (até 6 vezes).
- Ritmo do mês (regra do Carlos): cada pessoa tem de estar em dia com a meta da sua ficha em cada dia útil (meta × dias úteis passados ÷ dias úteis do mês). Quem estiver atrás recupera nesse mesmo dia, nas corridas de minuto a minuto; quem está em dia não recebe mais. O resumo mostra «em dia: N até hoje».
- A meta do mês de cada pessoa vem do «Objetivo semanal deste cliente» da ficha × 4 (antes ficava 12 para todos).
- Dias (regra do Carlos): candidatura normal à segunda, quarta e sexta, uma por pessoa; nunca duas no mesmo dia. Quem estiver atrás do ritmo (meta × segundas/quartas/sextas passadas ÷ as do mês) recupera à terça ou à quinta, uma por dia. Fim de semana nada. A meta do mês não é ultrapassada.

## 18.12.2026 — RAV: envio automático um cliente de cada vez
- Sexta 18.12 não saiu nada (nem candidaturas nem o resumo, confirmado no Resend). A corrida das 8h tratava todos os clientes de seguida e só no fim mandava o resumo; as corridas de minuto a minuto começavam por cima dela.
- Agora, de minuto a minuto (dias úteis, 8h–18h59 de Zurique): cadeado (nunca duas corridas ao mesmo tempo), um cliente por corrida, estado do dia em `rav-automation/dia/AAAA-MM-DD.json`. Cliente que falhe 3 vezes passa à frente e aparece no resumo com ATENÇÃO.
- Resumo para o escritório quando todos estão tratados; às 8h45, se ainda faltar alguém, resumo PARCIAL com os nomes. Se o Resend falhar, o erro fica guardado e o resumo volta a tentar.
- Imagens dos anúncios originais só quando não há mais nada para fazer.
- Horários: `["*/5 * * * *","* 7-17 * * MON-FRI"]` (na Cloudflare 1 = domingo: «1-5» era domingo a quinta e a sexta nunca corria) (retirados `0 7 * * 1-5` e o único de 15.12).
- Definições de envio: linha «Hoje: X de N cliente(s) tratados… Resumo enviado às hh:mm».
- Teste: `node testes/rav-corrida/corrida.mjs`.

## 18.12.2026 — RAV: respostas das empresas chegam ao cliente
- Problema: as candidaturas saíam De info@trennlux.ch (Responder para = cliente); confirmações automáticas respondiam ao «De» e caíam no info@.
- Com `RAV_REPLY_DOMAIN = "bewerbung.trennlux.ch"` (só depois de o Resend verificar o domínio): cada cliente envia de um endereço próprio (`nome-xxxxxx@bewerbung.trennlux.ch`); Responder para continua o e-mail do cliente.
- O Resend recebe em bewerbung.trennlux.ch (MX na Hostpoint só para o subdomínio; o MX do trennlux.ch não muda) e chama `/resend/respostas` (webhook `email.received`, assinatura com o segredo `RESEND_WEBHOOK_SECRET`). O programa reencaminha a resposta ao cliente com os anexos e regista-a na ficha (`replies`). Sem cliente → info@ com «SEM CLIENTE».
- Teste: `node testes/rav-corrida/respostas.mjs`.
- Cópia para o escritório: por cada candidatura enviada, o info@ recebe «Cópia: Cliente → Empresa» com a Bewerbung em PDF, os anexos enviados e o Inserat ORIGINAL (página do portal; se ainda não houver, o Inserat do Job-Room). O cliente não recebe cópia da candidatura.
- Cópia da Bewerbung em PDF com aspeto de e-mail do Outlook (Von, Gesendet, An, Antwort an, Betreff, Anlagen, texto), sem marca Trennlux; cabeçalhos reais do e-mail arquivado. Endereço do cliente: nome.apelido@bewerbung.trennlux.ch.
