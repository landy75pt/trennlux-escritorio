# Apps da Marisa e da Flávia na App Store — dossier

Criado a 9 de dezembro de 2026. Decisão do Carlos (09.12.2026): **uma app para cada uma, na conta Apple do Carlos**.
Parte do que já foi feito para a My Sauberlux (repositório taskio, ramo `my-sauberlux-app-store`).

## 1. Como as apps estão feitas

| O quê | Kosmetik by Marisa | FP Aesthetic |
|---|---|---|
| Projeto iPhone | `mobile/marisa/` | `mobile/flavia/` |
| O que abre | `https://marisa.taskio.ch/salao?app=ios` | `https://flaviapereira.taskio.ch/salao?app=ios` |
| Bundle ID | `ch.taskio.marisa` | `ch.taskio.flavia` |
| Nome debaixo do ícone | Marisa | FP Aesthetic |
| Ícone (1024 px) | lótus dourado «KOSMETIK by Marisa» sobre preto | «FP AESTHETICS» sobre areia |
| Línguas | português (principal) e alemão | português (principal) e alemão |

Capacitor 9, iOS 16 ou mais recente, só iPhone, só ao alto. O mesmo código do Worker serve o Safari e a app.

**O que a app faz a mais do que o site** (para a Apple não a recusar como «só um site», regra 4.2):

- **Avisos nativos da Apple** de cada marcação nova (APNs), sem botões: o iPhone pergunta uma vez ao abrir a caixa. Bolinha no ícone, apagada ao abrir.
- **Face ID nativo** sempre que a caixa abre (com recurso ao código do iPhone).
- **Câmara** para fotografar faturas das despesas e fotos de trabalhos.
- Ecrã próprio sem Internet (PT/DE) e abertura com o logótipo.
- Na app não aparece o convite «Instale a app».

Código: `salonNativeUI` e `salonApnsSend` em `cloudflare/standalone.js`; plugin nativo `SalaoNative` em `mobile/*/ios/App/App/CapacitorView.swift`.

## 2. Passos do Carlos (por ordem)

1. **Terminar a inscrição no Apple Developer** (Individual, Apple ID silva@trennlux.ch).
2. **Registar os dois Bundle IDs** em developer.apple.com → Identifiers → +: `ch.taskio.marisa` e `ch.taskio.flavia`, os dois com *Push Notifications* ligado.
3. **Criar as duas apps no App Store Connect** (Apps → +): língua principal português (Portugal); SKU `kosmetik-marisa` e `fp-aesthetic`.
4. **Chave da API do App Store Connect** e **chave das notificações (APNs)**: as mesmas da My Sauberlux servem (se ainda não existirem, ver o dossier da My Sauberlux, passos 3–5).
5. Pôr os valores nos sítios certos (nunca por chat, e-mail ou WhatsApp):
   - **GitHub** deste repositório (Settings → Secrets → Actions): `APPLE_TEAM_ID`, `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8`
   - **Cloudflare** (Worker `trennlux-escritorio` → Settings → Variables and Secrets): `APNS_KEY` (conteúdo do `.p8` das notificações), `APNS_KEY_ID`, `APNS_TEAM_ID` e `SALAO_REVISAO_CODIGO` (6 números à escolha, para a revisão da Apple).
6. GitHub → Actions → «Apps de iPhone dos salões» → Run workflow → escolher `marisa` (depois `flavia`) → a app chega ao **TestFlight** → experimentar no iPhone.
7. Preencher a ficha (secção 3), a privacidade (secção 4), pôr as capturas (secção 6) e enviar para revisão.

## 3. Ficha da loja

Preço: grátis · Classificação etária: 4+ · Categoria: Estilo de vida; secundária: Empresas.

### Kosmetik by Marisa

- **Nome:** Kosmetik by Marisa
- **Copyright:** © 2026 Marisa Kosmetikerin
- **URL de apoio:** https://marisa.taskio.ch/salao
- **URL da política de privacidade:** https://marisa.taskio.ch/salao/privacidade
- **Subtítulo (PT):** Beleza e marcações em Zürich
- **Texto promocional (PT):** Marque o seu tratamento em poucos toques, a qualquer hora. Depilação, unhas, sobrancelhas e tratamentos de rosto e corpo em Zürich.
- **Descrição (PT):**

> Kosmetik by Marisa é a app do salão da Marisa, na Kalkbreitestrasse 42, em Zürich.
>
> Para as clientes:
> • Ver todos os tratamentos com preço e duração
> • Marcar online: escolher o tratamento, o dia e a hora livres
> • Confirmação da Marisa por WhatsApp
> • Em português e em alemão
>
> Para a Marisa (entrada reservada, com Face ID):
> • Aviso no telemóvel a cada marcação nova
> • Agenda do dia, confirmar ou recusar pedidos
> • Registar o que recebe e o que gasta, com foto da fatura pela câmara
> • Recibos para as clientes por WhatsApp ou e-mail

- **Palavras-chave (PT):** estética,beleza,depilação,unhas,sobrancelhas,manicure,pedicure,Zürich,marcação,salão
- **Alemão — Untertitel:** Kosmetik und Termine in Zürich
- **Werbetext:** Buchen Sie Ihre Behandlung in wenigen Schritten, jederzeit. Haarentfernung, Nägel, Augenbrauen, Gesichts- und Körperbehandlungen in Zürich.
- **Beschreibung:** Kosmetik by Marisa ist die App des Kosmetiksalons von Marisa an der Kalkbreitestrasse 42 in Zürich. Für Kundinnen: alle Behandlungen mit Preis und Dauer sehen, online einen freien Termin buchen, Bestätigung per WhatsApp, auf Portugiesisch und Deutsch. Für Marisa (geschützter Bereich mit Face ID): Mitteilung bei jeder neuen Buchung, Tagesagenda, Anfragen bestätigen oder ablehnen, Einnahmen und Ausgaben mit Foto der Rechnung erfassen, Quittungen per WhatsApp oder E-Mail.
- **Schlüsselwörter:** Kosmetik,Haarentfernung,Nägel,Augenbrauen,Maniküre,Pediküre,Zürich,Termin,Salon

### FP Aesthetic

- **Nome:** FP Aesthetic
- **Copyright:** © 2026 Flávia Pereira
- **URL de apoio:** https://flaviapereira.taskio.ch/salao
- **URL da política de privacidade:** https://flaviapereira.taskio.ch/salao/privacidade
- **URL de marketing:** https://www.instagram.com/flaviaaesthetic2026
- **Subtítulo (PT):** Beleza e marcações em Wetzikon
- **Texto promocional (PT):** Pestanas, sobrancelhas, depilação a laser e cuidados de beleza em Wetzikon. Veja os trabalhos, as avaliações e marque online.
- **Descrição (PT):**

> FP Aesthetic é a app do espaço de beleza da Flávia Pereira, em Wetzikon.
>
> Para as clientes:
> • Ver os trabalhos e as avaliações de outras clientes
> • Todos os tratamentos com preço e duração
> • Marcar online: escolher o tratamento, o dia e a hora livres
> • Deixar a sua avaliação
> • Em português e em alemão
>
> Para a Flávia (entrada reservada, com Face ID):
> • Aviso no telemóvel a cada marcação nova
> • Agenda do dia, confirmar ou recusar pedidos
> • Registar o que recebe e o que gasta, com foto da fatura pela câmara
> • Recibos para as clientes por WhatsApp ou e-mail

- **Palavras-chave (PT):** estética,pestanas,sobrancelhas,laser,depilação,beleza,Wetzikon,marcação,lashes
- **Alemão — Untertitel:** Kosmetik und Termine in Wetzikon
- **Werbetext:** Wimpern, Augenbrauen, Laser-Haarentfernung und Schönheitspflege in Wetzikon. Arbeiten und Bewertungen ansehen und online buchen.
- **Beschreibung:** FP Aesthetic ist die App von Flávia Pereiras Beauty-Studio in Wetzikon. Für Kundinnen: Arbeiten und Bewertungen ansehen, alle Behandlungen mit Preis und Dauer, online einen freien Termin buchen, selbst eine Bewertung schreiben, auf Portugiesisch und Deutsch. Für Flávia (geschützter Bereich mit Face ID): Mitteilung bei jeder neuen Buchung, Tagesagenda, Anfragen bestätigen oder ablehnen, Einnahmen und Ausgaben mit Foto der Rechnung erfassen, Quittungen per WhatsApp oder E-Mail.
- **Schlüsselwörter:** Kosmetik,Wimpern,Augenbrauen,Laser,Haarentfernung,Beauty,Wetzikon,Termin,Lashes

## 4. Privacidade na App Store («App Privacy»)

Recolha de dados: **sim**. Nada é usado para seguimento (*tracking*) nem publicidade. Igual nas duas apps.

| Tipo de dado | Ligado à pessoa | Para quê |
|---|---|---|
| Nome e telefone (marcação) | sim | Funcionamento da app |
| Conteúdo do utilizador (avaliações, fotos de faturas) | sim | Funcionamento da app |
| Identificador do aparelho (token dos avisos, só a dona) | sim | Funcionamento da app |

Face ID: fica no iPhone; não é enviado. Nenhum dado de saúde. As clientes não criam conta (por isso não é precisa a opção «apagar conta»).

## 5. Revisão da Apple

- **Conta de teste:** campo «utilizador» `revisao`, «palavra-passe» = o código `SALAO_REVISAO_CODIGO`. Na app: roda dentada no canto → escrever o código. Abre uma **caixa de demonstração** só com dados fictícios: não toca na caixa verdadeira nem na contabilidade (`revisao-<nome>` no R2). **Para desligar depois da aprovação:** apagar o segredo na Cloudflare.
- **Nota para a revisão (inglês) — Marisa:** «Kosmetik by Marisa is the app of Marisa's beauty salon in Zurich, Switzerland. Clients browse treatments with prices and durations and book a free slot online (no account needed). The owner opens the protected area (gear icon, then the code below, then Face ID on later launches) to receive native push notifications for new bookings, manage the daily agenda, record income and expenses with a camera photo of the invoice, and send receipts. The demo code opens a sample salon with fictitious data.»
- **Nota — Flávia:** a mesma, com «FP Aesthetic is the app of Flávia Pereira's beauty studio in Wetzikon, Switzerland. Clients also see her work photos and reviews and can leave a review.»
- **Risco conhecido:** as duas apps têm a mesma base e saem da mesma conta (regras 4.2.6 e 4.3). Por isso cada uma tem nome, ícone, cores, textos, capturas e conteúdos próprios. Se a Apple recusar, a resposta é pedir que cada salão publique na sua conta, ou juntar as duas numa app Taskio.

## 6. Capturas de ecrã

iPhone 6,9" (1320 × 2868), só com dados fictícios, em `docs/app-store/marisa/` (7) e `docs/app-store/flavia/` (6). Geradas por `node testes/salao/loja.mjs` (também testa a parte nativa).

## 7. Pendente

- **Marisa:** telefone já posto (+41 76 570 23 03, 09.12.2026); falta o e-mail do salão (a Apple pede um contacto na página de apoio e na política de privacidade). Fica em `salonBrands['marisa.taskio.ch'].site`.
- Compilar no Mac da GitHub só depois de haver conta Apple (o teste de compilação sem assinatura corre sozinho em cada alteração em `mobile/`).
