// Development-only preview. Every record lives in memory and is fictitious.
// This helper is not assembled into, or served by, the production Worker.
import http from 'node:http';
import {randomUUID, webcrypto} from 'node:crypto';
import worker from '../dist/server/index.js';

globalThis.crypto ??= webcrypto;
// Keep QA isolated even if an external integration button is selected.
globalThis.fetch = async () => {
  throw new Error('A pré-visualização usa dados fictícios e não permite ligações externas.');
};

const stored = new Map();
const toBytes = async value => {
  if (typeof value === 'string') return Buffer.from(value);
  if (value instanceof ArrayBuffer) return Buffer.from(value);
  if (ArrayBuffer.isView(value)) return Buffer.from(value.buffer, value.byteOffset, value.byteLength);
  return Buffer.from(await new Response(value).arrayBuffer());
};
const metadata = row => ({
  key: row.key, etag: row.etag, httpEtag: '"' + row.etag + '"',
  size: row.bytes.length, uploaded: row.uploaded,
  httpMetadata: {...row.httpMetadata}, customMetadata: {...row.customMetadata},
  writeHttpMetadata(headers) {
    if (row.httpMetadata.contentType) headers.set('Content-Type', row.httpMetadata.contentType);
    if (row.httpMetadata.cacheControl) headers.set('Cache-Control', row.httpMetadata.cacheControl);
    if (row.httpMetadata.contentDisposition) headers.set('Content-Disposition', row.httpMetadata.contentDisposition);
  }
});
const bucket = {
  async get(key) {
    const row = stored.get(key);
    if (!row) return null;
    return {
      ...metadata(row), body: new Uint8Array(row.bytes),
      async text() { return row.bytes.toString('utf8'); },
      async json() { return JSON.parse(row.bytes.toString('utf8')); },
      async arrayBuffer() { return Uint8Array.from(row.bytes).buffer; }
    };
  },
  async head(key) { const row = stored.get(key); return row ? metadata(row) : null; },
  async put(key, value, options = {}) {
    const bytes = await toBytes(value), previous = stored.get(key), condition = options.onlyIf;
    if (condition?.etagMatches && previous?.etag !== condition.etagMatches) return null;
    if (condition?.etagDoesNotMatch === '*' && previous) return null;
    if (condition?.etagDoesNotMatch && condition.etagDoesNotMatch !== '*' && previous?.etag === condition.etagDoesNotMatch) return null;
    const row = {
      key, bytes: Buffer.from(bytes), etag: randomUUID(), uploaded: new Date(),
      httpMetadata: options.httpMetadata || {}, customMetadata: options.customMetadata || {}
    };
    stored.set(key, row);
    return metadata(row);
  },
  async delete(keys) { for (const key of Array.isArray(keys) ? keys : [keys]) stored.delete(key); },
  async list({prefix = '', delimiter, cursor, limit = 1000} = {}) {
    const entries = new Map();
    for (const key of [...stored.keys()].sort()) {
      if (!key.startsWith(prefix)) continue;
      const rest = key.slice(prefix.length), split = delimiter ? rest.indexOf(delimiter) : -1;
      if (split >= 0) {
        const name = prefix + rest.slice(0, split + delimiter.length);
        entries.set(name, {prefix: name});
      } else entries.set(key, {object: metadata(stored.get(key))});
    }
    const all = [...entries.values()], start = Math.max(0, Number(cursor) || 0);
    const selected = all.slice(start, start + limit), truncated = start + selected.length < all.length;
    return {
      objects: selected.flatMap(row => row.object ? [row.object] : []),
      delimitedPrefixes: selected.flatMap(row => row.prefix ? [row.prefix] : []),
      truncated, ...(truncated ? {cursor: String(start + selected.length)} : {})
    };
  }
};

const fixtureUser = 'office-preview-fixtures';
const env = {BUCKET: bucket, RAV_EXTRA_LOGIN: 'paused'};
const seedOrigin = 'http://office-preview.invalid';
async function fixtureRequest(path, body) {
  const response = await worker.fetch(new Request(seedOrigin + path, {
    method: body ? 'POST' : 'GET',
    headers: {'oai-authenticated-user-id': fixtureUser, Origin: seedOrigin, 'X-RAV-Write': '1', 'Content-Type': 'application/json'},
    ...(body ? {body: JSON.stringify(body)} : {})
  }), env);
  const result = await response.json();
  if (!response.ok) throw new Error('Não foi possível preparar os dados fictícios: ' + (result.error || response.status));
  return result;
}
async function seed() {
  for (const name of ['Cliente de demonstração', 'Empresa de demonstração']) {
    const {rev} = await fixtureRequest('/escritorio/api');
    await fixtureRequest('/escritorio/api', {action: 'client', rev, name});
  }
  const {state} = await fixtureRequest('/escritorio/api');
  const company = Object.values(state.clients).find(client => client.name.toLocaleLowerCase('pt-PT') === 'empresa de demonstração');
  const path = '/escritorio/payroll/' + company.id;
  let current = await fixtureRequest(path);
  current = await fixtureRequest(path, {action: 'company', rev: current.rev, data: {contactPerson: 'Contacto de demonstração'}});
  const month = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit'}).format(new Date());
  current = await fixtureRequest(path, {
    action: 'employee', rev: current.rev,
    data: {name: 'Funcionário de demonstração', effectiveFrom: month, salaryType: 'hourly', hourlyRateCents: 3000, active: true}
  });
  await fixtureRequest(path, {action: 'year', rev: current.rev, year: Number(month.slice(0, 4)), data: {salaryCount: 12}});
}

await seed();
const option = name => {
  const index = process.argv.indexOf(name);
  return index < 0 ? undefined : process.argv[index + 1];
};
const port = Number(option('--port') || process.env.PORT || 3000);
const host = option('--host') || '0.0.0.0';
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT inválida.');
const server = http.createServer(async (incoming, outgoing) => {
  try {
    const forwardedProtocol = String(incoming.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
    const origin = incoming.headers.origin
      ? new URL(incoming.headers.origin).origin
      : (forwardedProtocol === 'https' ? 'https' : 'http') + '://' + incoming.headers.host;
    const url = new URL(incoming.url || '/', origin), headers = new Headers();
    if (url.pathname === '/__preview/mobile') {
      outgoing.writeHead(200, {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store'});
      outgoing.end('<!doctype html><html lang="pt-PT"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Escritório · Pré-visualização móvel</title><style>body{margin:0;padding:24px;background:#e9edf0;font:14px system-ui;color:#29333a}p{margin:0 0 12px}iframe{display:block;width:390px;height:844px;border:1px solid #ccd2d6;background:white;border-radius:12px}</style><p>Pré-visualização móvel · 390 px · dados fictícios</p><iframe title="Escritório em ecrã móvel" src="/escritorio"></iframe></html>');
      return;
    }
    for (const [key, value] of Object.entries(incoming.headers)) {
      if (value != null) headers.set(key, Array.isArray(value) ? value.join(', ') : value);
    }
    headers.set('oai-authenticated-user-id', fixtureUser);
    headers.set('oai-authenticated-user-email', 'preview@example.invalid');
    headers.set('Origin', url.origin);
    const chunks = [];
    let length = 0;
    for await (const chunk of incoming) {
      length += chunk.length;
      if (length > 40 * 1024 * 1024) {
        outgoing.writeHead(413, {'Content-Type': 'text/plain; charset=utf-8'});
        outgoing.end('Ficheiro demasiado grande para esta pré-visualização.');
        return;
      }
      chunks.push(chunk);
    }
    const method = incoming.method || 'GET', body = Buffer.concat(chunks);
    const request = new Request(url, {
      method, headers,
      ...(!['GET', 'HEAD'].includes(method) && body.length ? {body} : {})
    });
    const response = await worker.fetch(request, env);
    const responseHeaders = Object.fromEntries(response.headers);
    responseHeaders['cache-control'] = 'no-store';
    outgoing.writeHead(response.status, responseHeaders);
    outgoing.end(method === 'HEAD' ? undefined : Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    if (!outgoing.headersSent) outgoing.writeHead(500, {'Content-Type': 'application/json; charset=utf-8'});
    outgoing.end(JSON.stringify({error: error.message || 'Erro da pré-visualização.'}));
  }
});
server.listen(port, host, () => console.log('Pré-visualização do escritório pronta; apenas dados fictícios em memória.'));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)));
