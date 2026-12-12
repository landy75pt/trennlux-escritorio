# Teste do anúncio original para o RAV

Portais simulados em `portal/` (jobs.ch e jobup.ch com dados JobPosting e logótipo; LinkedIn fechado).

```
ANUNCIOS_SIMULADOS=$PWD/testes/anuncio/portal node testes/salao/servidor.mjs &
node testes/anuncio/e2e.cjs      # gravar candidaturas com link, anúncio guardado, PDF, ficha; SHOTS=pasta
node testes/anuncio/pacote.mjs   # pacote do mês no servidor (716.007 + anúncios + cópia do e-mail)
```
