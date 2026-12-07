# Alterações ao Worker publicado

Base: código do Worker `trennlux-escritorio` em produção a 03.12.2026 (versão de 09:30 UTC), lido diretamente da Cloudflare.

## 07.12.2026 (noite) — App do salão: Registar fechado até escolher; ícone «Marisa»

- O Registar abre só com «Entradas / Saídas»; ao tocar num deles abre o resto do formulário; depois de «Recebido»/«Pago» volta a fechar.
- Ícone da app: os dois quadrados e «Marisa» por baixo (sem «taskio»); nome por baixo do ícone no telemóvel: «Marisa» (o telemóvel só mostra uma linha). Endereços do ícone com `?v=marisa4`.

## 07.12.2026 — App do salão: primeiro «O quê?», depois a lista certa; Movimentos

- Registar (Recebi): a primeira pergunta é «O quê?» (Tratamento / Venda de produtos). Tratamento → lista dos tratamentos da tabela («Outro tratamento» para um valor livre). Venda de produtos → lista «Os seus produtos» (os que ela já vendeu, com o último preço, que se preenche sozinho) ou «Outro produto» com o nome a escrever; o produto novo fica na lista para a vez seguinte.
- «Como pagou a cliente?» passa para o fim, logo antes do botão, que diz «Confirmar» (o «Recebi»/«Paguei» já está em cima) (confirmação «Registado»). No «Recebido»: Hoje · Semana · Mês. Nos registos de hoje, o «Recibo» é discreto (ícone e texto dourado, do tamanho do valor).
- Em cima «Entradas» / «Saídas» (em vez de Recebi/Paguei); nas entradas, «Tratamentos» / «Produtos». A forma de pagamento é uma lista (TWINT por defeito, depois Dinheiro, Cartão, Transferência). No «Recebido» só as entradas (sem a linha das despesas). Recibo só com o desenho, nos registos de hoje e nos Movimentos (na linha do valor).
- Separadores: Registar · Movimentos · Agenda · Clientes. A Agenda mostra um dia de cada vez, com setas para o dia anterior/seguinte (tocar na data volta a hoje). A lista de clientes passa para o separador Clientes.
- Botões quadrados iguais aos das setas para a cruz (apagar) e o recibo, nos Movimentos e nos Registos de hoje; «Anular», «Lembrete» e «Editar» com o mesmo estilo.
- Movimentos: «Dia · Semana · Mês» com setas para o período anterior/seguinte (tocar no título volta ao atual).
- Agenda mais compacta: sem preço nem botão «Recebi»; botão «Anular» em cada marcação.
- Clientes: «+ Nova cliente» (nome, telemóvel obrigatório, email opcional, língua, consentimento; telemóvel também obrigatório na Nova marcação) e «Editar» em cada cliente; dentro de Editar, «Apagar cliente».
- Movimentos no telemóvel: a cruz (apagar) fica à direita, na linha da data; o Recibo à direita, em vez de por baixo.

## 07.12.2026 — App do salão: Registos de hoje

- Em cada registo de hoje, o botão «Recibo» (ou «Juntar/Ver fatura») fica na linha do tratamento, à direita; o valor («+ 20.00») fica na linha da forma de pagamento («Dinheiro»), com a base das letras alinhada.

## 07.12.2026 — Código fixo para o computador

- Na entrada (`/entrar`), «Tenho um código fixo»: e-mail + código escolhido pelo Carlos (6 a 12 números; recusa códigos fáceis). Guardado só como PBKDF2 em `_entrada/fixo/`; no máximo 6 tentativas por e-mail e 20 por ligação em 15 minutos.
- Criar ou mudar o código: Configurações → «Entrada no Escritório» → «Mudar código fixo» (abre `/entrar?fixo=1`, com a sessão aberta).
- Teste: `testes/entrada/e2e.cjs` (26 verificações).

## 07.12.2026 — Espaços iguais na app do salão e nada de azul no Escritório

- App do salão: o mesmo espaço (24 px) entre o logótipo e os três botões (Registar, Movimentos, Marcações), entre os botões e o primeiro cartão, e entre cartões; mais ar por cima do logótipo (36 px). Antes: 4 px por cima dos botões e 44 px por baixo.
- Escritório (efeito de vidro): a luz azul no canto de baixo e o fim azulado do fundo passam a bronze/castanho, nos temas claro e escuro. O azul fica só nas apps Taskio.

## 07.12.2026 — Entrada própria do Escritório (sem a página do Cloudflare Access)

- Nova página `/entrar` com as cores da Trennlux (castanho muito escuro, dourado, ave dourada, vidro): **Entrar com Face ID** (chave de acesso do aparelho) ou **código de 6 números por e-mail** (Resend, de info@trennlux.ch, só para os `ALLOWED_EMAILS`; vale 10 minutos, 5 tentativas; no máximo 5 envios por 15 minutos; a resposta não revela que e-mails existem).
- Sessão própria `__Host-tl_sessao` (90 dias, HttpOnly, Secure); no R2 só o SHA-256 do token (`_entrada/sessao/`). Chaves do Face ID em `_entrada/chave/`.
- O Cloudflare Access **continua a valer** enquanto estiver ligado: nada muda até ser desligado. Com sessão do Access, `/entrar` mostra «Ativar Face ID neste aparelho», para ativar antes de desligar o Access.
- Sem sessão, as páginas do escritório levam a `/entrar?volta=…`; os pedidos da API recebem 401.
- Teste: `testes/entrada/e2e.cjs` (19 verificações, autenticador virtual do Chromium). `testes/salao/servidor.mjs` aceita `RESEND_SIMULADO` e o anfitrião `localhost`.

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

## 05.12.2026 — Plano de contas ShakeHands e menus
- Contabilidade Express: todas as empresas passam a usar o plano de contas ShakeHands (38 contas). As contas provisórias antigas passam para as novas (ex.: 3400 → 6200 Dienstleistungen, 5000 → 4000 Lohn Mitarbeiter, 6000 Rendas → 4100, 6940 → 4220 Bankspesen), com os movimentos, regras memorizadas e funções da classificação. 1090, 1100, 1170, 1500, 2000, 2200 e 2800 ficam provisórias. Uma empresa com uma conta confirmada no mesmo número e outro significado, ou cujos movimentos não se possam mudar com segurança, fica como está.
- «Contabilidade Express» passa a ser uma opção normal do submenu «Empresa» (depois de «Seguros e contribuições»). Saem os botões amarelos da barra lateral, da ficha «Dados da empresa» e da lista de empresas (fica só «Abrir»).
- Início: saem os botões «RAV Assist» e «Contabilidade Express» de cima; passam para os Atalhos. Os cartões «Para tratar» e «Atalhos» ficam com a mesma altura.
- Seguros e contribuições: novo quadro «Declarações do ano» por empresa, separado em «Seguradoras» (UVG, KTG…) e «Contribuições e entidades estatais» (SVA, Pensionskasse, MWST…). Para cada entidade: nome, n.º de contrato, declaração e a data em que foi feita e enviada (com nota). «Editar entidades» acrescenta, muda ou remove entidades. As taxas (Versicherungen und Beiträge) continuam por baixo.
- SVA com «Lohndeklaration (formulário SVA)»; RPK Reinigung (GAV) e Quellensteuer (Steueramt) entram como contribuições fixas; botões «+ Acrescentar seguro» e «+ Acrescentar contribuição» por baixo de cada quadro.

## 05.12.2026 — Movimentos do Inhaber e 4320
- GmbH / AG: os movimentos do Carlos vão para a 4000 nos dois sentidos (saída: Soll 4000 / Haben 1020; entrada: Soll 1020 / Haben 4000), sem ficar por confirmar. A 2110 Lohn Privat Bezug fica só para as Einzelfirmen. Movimentos e regras que tinham ido para a 2110 numa GmbH passam para a 4000.
- O Carlos é reconhecido também pelo nome ao contrário («Silva Carlos»), pelos nomes e pelos IBAN privados indicados em «Configurar classificação» (campo novo «IBAN privados do Inhaber»).
- 4320 passa a chamar-se «Fahrzeugaufwand».
- Nova conta 1530 «Fahrzeuge (Anlagevermögen)» para as viaturas compradas (bem da empresa). Os movimentos que estavam na 3000 Fahrzeuge, em projetos abertos, passam para a 1530. A 3000 continua no plano.
- Trennlux GmbH: pagamentos a Jorge Costa Rodrigues (compra da carrinha) vão sozinhos para a 1530, sem ficar por confirmar.
- Classificação automática de contrapartes indicadas pelo Carlos (Leasing Mercedes-Benz Financial 4160; Strassenverkehrsamt 4560; SVA 4070; Vita Sammelstiftung 4080; Suva 4085 nova; AXA 4520; Swisscom 4730; Urlimann, Spar Tankstelle, Hausermann Station 4650; Borioli, Hausermann, Best Drive, Mercedes-Benz Automobil, Fábio de Souza e multas 4320; Migros, Bauhaus, Jumbo, Bruno Röllin 4790; Grill/Takeaway/Bistro 4091; Saldo Dienstleistungspreis 4220; ordenados de Rodrigo Martins Costa, Georg Imre e Zukri El Amrani 4000; Sauberlux GmbH 1440 Darlehen, conta nova). Na Trennlux GmbH a gasolina já não pede para conferir o talão.
- Contas novas no plano: 4085 Unfallversicherung (Suva), 4325 Privatanteil Fahrzeug, 4710 Home Office Büroaufwand, 4800 Abschreibung Fahrzeuge.

## 05.12.2026 — Caixa no modo escuro
- Quadros «Recebido / Faturado / Em aberto» com as cores do tema (antes fundo branco fixo; no modo escuro os números não se viam).
- Recebimentos de atendimentos sem cliente mostram «Cliente de passagem» (antes só «.»).

## 05.12.2026 — Aprender com a Buchungsliste ShakeHands
- Plano de contas → «Aprender com Buchungsliste ShakeHands»: lê o PDF exportado do ShakeHands (data, beleg, texto, Soll, Haben, valor; texto em várias linhas junta-se ao lançamento).
- O plano de contas do programa não muda (decisão do Carlos: o plano do programa é o certo). Cada conta da lista é ligada a uma conta do programa, com sugestão automática (ex.: SF Reinigung 3000 Wareneinkauf → 3800, 3800 Fremdarbeiten → 4050, 1120 Fahrzeuge → 1530, 4050 UVG/KTG → 4085, 4760 Rechtsschutz → 4530, 4170 Miete Hebebühne → 4790, 6270 → 4325); refeições (Verpflegung) → 4091.
- As contrapartes (texto depois da «/» e o início do texto) ficam em `s.learned.rules` e são usadas nas sugestões depois do histórico confirmado; com contas diferentes para a mesma contraparte fica por conferir. Movimentos confirmados não mudam.
- Pode guardar-se como modelo (`express-modelos/<nome>.json`) e aplicá-lo noutra empresa com «Aplicar modelo de contrapartes»; «Esquecer contrapartes aprendidas» remove-as.
- Testado localmente com a Buchungsliste 2025 da SF Reinigung: 387 lançamentos, 151 contrapartes; modelo aplicado numa segunda empresa; sem erros na consola.

## 05.12.2026 — AXA conforme o seguro
- Pagamentos à AXA: com UVG, KTG, Unfall…, Kranken… ou Taggeld no texto → 4085; com Haftpflicht ou Rechtsschutz → 4530; sem indicação → 4520 Fahrzeugversicherung, como antes. Vale para todas as empresas.

## 05.12.2026 — RAV Assist: procura, envio e pacote do mês automáticos
- `ravDailyRun` (Cron, ainda desligado): por cliente ativo, procura no Job-Room (1 por dia, até à meta semanal; anúncios com pessoa de contacto primeiro; só com morada da empresa e percentagem), arquiva o Inserat em PDF (`inseratPdf`, a partir do registo oficial; o .json fica em `adData`), guarda e-mail de candidatura, percentagem e tratamento (Frau/Herr) e envia as candidaturas prontas pelo SMTP2GO com cópia .eml. Rascunhos com mais de 14 dias ou anúncios retirados não são enviados.
- Candidatura válida: dados da empresa, cargo e percentagem (pessoa de contacto com prioridade, não obrigatória). Saudação do e-mail com o apelido: «Sehr geehrte Frau Muster».
- `ravMonthRun` (Cron do último dia do mês, 18:00, ainda desligado): por cliente, PDF com o formulário 716.007 preenchido (pdf-lib no servidor, `PDFLibServer`) e os Inserats do mês, enviado por e-mail ao escritório; cópia guardada em `files/`.
- RAV Assist → Definições de envio → «Automação RAV»: e-mail do escritório para o pacote mensal, estado da última procura e «Enviar exemplo agora» (não envia nada às empresas nem marca nada).
- Os horários automáticos só serão ligados no `wrangler.toml` depois de o Carlos aprovar o exemplo.
- Pacote mensal e exemplo vão por defeito para info@trennlux.ch (pedido do Carlos). Exemplo único pelo Cron `45 13 5 12 *` (05.12.2026, 14:45 em Zurique); resultado em `rav-automation/example.json` e nas Definições de envio.

## 05.12.2026 — Envio de e-mails pelo Resend
- As chaves `re_…` passam a enviar pelo Resend (API `https://api.resend.com/emails`): candidaturas (com a cópia .eml arquivada como antes), pacote do mês e exemplo. As chaves `api-…` continuam a ir pelo SMTP2GO.
- Verificação da chave Resend: domínio do remetente acrescentado e verificado no Resend.
- Sem `RAV_RELAY_TOKEN`, a chave fica cifrada com um segredo aleatório guardado no R2 privado (`mail-settings/seal`).
- Ao guardar a chave, se ainda não saiu nenhum exemplo, o programa envia sozinho o exemplo do pacote do mês para info@trennlux.ch.
- Correção: o estado da «Automação RAV» nas Definições de envio dava erro 502.
- Cron do exemplo de 05.12 retirado (`crons = []`); os horários diários e mensais continuam desligados até aprovação.

## 05.12.2026 — App do salão ligada à Contabilidade Express
- Nova área **/salao**: app de caixa e marcações de um salão (primeiro caso: Kosmetik by Marisa), para instalar no telemóvel. Regista receitas (dinheiro, TWINT, cartão, transferência) e despesas, recibos por WhatsApp/e-mail/imagem e marcações com lembrete por WhatsApp.
- Cada registo entra logo na Contabilidade Express da empresa ligada, já com Soll/Haben no plano ShakeHands: tratamentos 6200, produtos 6000, renda 4100, material 3800, AHV própria 2110, outros 4790. Dinheiro no projeto «Caixa do salão AAAA» (1000); TWINT, cartão e banco no projeto «TWINT, cartão e banco (app do salão) AAAA» (1090, a anular com o crédito no extrato bancário).
- Para a Express vão só data, valor, tipo, forma de pagamento e n.º do recibo. Nomes, telefones, notas das receitas, marcações e a lista de clientes ficam só na área do salão.
- Registos apagados ou alterados na app são refeitos na Express; uma correção de conta feita pelo escritório numa linha mantém-se. Com o projeto concluído ou arquivado, nada muda e o escritório vê o aviso.
- Marcações com lista de clientes: ao escrever o nome, a app preenche telefone, e-mail e língua; nome novo cria a cliente (consentimento uma vez). A lista pode ser apagada cliente a cliente.
- **/escritorio/salao** (só escritório): criar a empresa (cliente + ficha ativa), ligar a app, indicar o e-mail de quem a usa (opcional), sincronizar, encher e apagar **dados de demonstração**, abrir a app como a cliente a vê (`/salao?empresa=ID`).
- Acesso: um e-mail ligado em /escritorio/salao só abre /salao da sua empresa (nunca o escritório nem a Express). Precisa também de entrar na política do Cloudflare Access para o caminho /salao.
- Testado localmente (testes/salao): 38 verificações ponta a ponta com R2 e Access simulados, sem erros na consola.

## 07.12.2026 (fim da manhã) — Currículo: acabamentos pedidos pelo Carlos
- Saiu a frase do topo («Preenche em português…») e o link «← RAV Assist». No lugar, botão **«Fechar e gravar»**: grava sempre, sem perguntar (rascunho e, com nome, apelido e telefone, o currículo em PDF na ficha) e volta à ficha do cliente.
- Carta para uma empresa: **«Dirigida a» Firma / Frau / Herr / nada**. Só com Frau ou Herr aparece o apelido da pessoa e a carta é dirigida a ela; com Firma ou nada, «Sehr geehrte Damen und Herren».
- Testado localmente: `testes/curriculo/e2e.cjs` (15) e `importar.cjs` (29), sem erros.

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
