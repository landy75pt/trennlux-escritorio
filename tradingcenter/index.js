// Tradingcenter → programa do escritório. O pedido segue igual (endereço, cabeçalhos e cookie da Access incluídos)
// para o Worker trennlux-escritorio, que faz toda a verificação. Única diferença: a app instalada no ambiente de
// trabalho a partir deste endereço chama-se «Tradingcenter» (mesmo ícone dourado).
export default {
 async fetch(req, env) {
  const res = await env.ESCRITORIO.fetch(req);
  if (req.method === 'GET' && new URL(req.url).pathname === '/escritorio/manifest.webmanifest' && res.ok) {
   const m = await res.json();
   return Response.json({ ...m, name: 'Tradingcenter', short_name: 'Tradingcenter' }, { headers: { 'Content-Type': 'application/manifest+json' } });
  }
  return res;
 }
};
