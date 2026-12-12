// Tradingcenter → programa do escritório. Sem lógica própria: o pedido segue igual (endereço, cabeçalhos e
// cookie da Access incluídos) para o Worker trennlux-escritorio, que faz toda a verificação.
export default { fetch: (req, env) => env.ESCRITORIO.fetch(req) };
