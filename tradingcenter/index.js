// Tradingcenter: deixa de apontar para o programa do escritório (12.12.2026). O Trading Center (repositório
// sinal-trading) vai passar a publicar-se com este nome; até lá, este endereço só mostra um aviso.
export default {
 fetch: () => new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Trading Center</title><body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#000;color:#f5f5f5;font:16px system-ui"><p>Trading Center: em mudança para este endereço.</p></body>', { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } })
};
