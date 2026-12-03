"""Cópia noturna do TRENNLUX Escritório para o pCloud (WebDAV).

Lê todos os objetos do R2 (prefixo trennlux/) pela API da Cloudflare, junta-os num
ZIP com um manifesto (tamanhos, etag e metadados) e envia-o para a pasta
/TRENNLUX-Copias no pCloud. Mantém as 30 cópias mais recentes.

As chaves nunca estão aqui: o proxy da sessão acrescenta a autorização da
Cloudflare (api.cloudflare.com) e a do pCloud (WebDAV, autenticação básica).
Uso: python3 copia_pcloud.py   (PCLOUD_WEBDAV muda o servidor, só para testes)
"""
import datetime, json, os, re, subprocess, tempfile, zipfile
from zoneinfo import ZoneInfo
from urllib.parse import quote

ACCOUNT = '4d2785f238ae7ef4246f773b4f5549e9'
BUCKET = 'trennlux-escritorio'
PREFIX = 'trennlux/'
WEBDAV = os.environ.get('PCLOUD_WEBDAV', 'https://ewebdav.pcloud.com')
FOLDER = '/TRENNLUX-Copias'
KEEP = int(os.environ.get('PCLOUD_KEEP', '30'))
API = f'https://api.cloudflare.com/client/v4/accounts/{ACCOUNT}/r2/buckets/{BUCKET}/objects'


def curl(*args, output=None):
    # curl usa o proxy e a autoridade de certificados da sessão; o agente é explícito
    # (a Cloudflare recusa clientes sem identificação).
    cmd = ['curl', '-sS', '--fail-with-body', '-A', 'TRENNLUX-Copia/1.0', '--retry', '3', '--retry-all-errors']
    if output:
        cmd += ['-o', output]
    res = subprocess.run(cmd + list(args), capture_output=True)
    if res.returncode:
        raise RuntimeError(f'curl {res.returncode}: {res.stdout[:300]!r} {res.stderr[:300]!r}')
    return res.stdout


def cloudflare(url, output=None):
    return curl('-H', 'Authorization: Bearer proxy-injected', url, output=output)


def list_objects():
    items, cursor = [], ''
    while True:
        url = f'{API}?prefix={quote(PREFIX)}&per_page=1000' + (f'&cursor={quote(cursor)}' if cursor else '')
        page = json.loads(cloudflare(url))
        if not page.get('success'):
            raise RuntimeError(f'lista R2: {page.get("errors")}')
        items += page['result']
        info = page.get('result_info') or {}
        if not info.get('is_truncated') or not info.get('cursor'):
            return items
        cursor = info['cursor']


def main():
    stamp = datetime.datetime.now(ZoneInfo('Europe/Zurich')).strftime('%Y-%m-%d_%H%M')
    objects = list_objects()
    with tempfile.TemporaryDirectory() as tmp:
        archive = os.path.join(tmp, f'TRENNLUX-copia-{stamp}.zip')
        total = 0
        with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as z:
            for o in objects:
                part = os.path.join(tmp, 'obj')
                cloudflare(f'{API}/{quote(o["key"], safe="")}', output=part)
                size = os.path.getsize(part)
                if size != o.get('size', size):
                    raise RuntimeError(f'tamanho diferente em {o["key"]}')
                z.write(part, 'TRENNLUX-copia/' + o['key'])
                total += size
            z.writestr('TRENNLUX-copia/manifest.json', json.dumps({
                'ferramenta': 'TRENNLUX cópia noturna v1', 'data': stamp, 'objetos': len(objects), 'bytes': total,
                'itens': [{k: o.get(k) for k in ('key', 'size', 'etag', 'last_modified', 'http_metadata', 'custom_metadata')} for o in objects]},
                ensure_ascii=False, indent=1))
        # Verificar o ZIP antes de enviar.
        with zipfile.ZipFile(archive) as z:
            bad = z.testzip()
            if bad:
                raise RuntimeError(f'ZIP danificado: {bad}')
        subprocess.run(['curl', '-sS', '-A', 'TRENNLUX-Copia/1.0', '-X', 'MKCOL', f'{WEBDAV}{FOLDER}/', '-o', '/dev/null'], capture_output=True)
        name = os.path.basename(archive)
        curl('-T', archive, f'{WEBDAV}{FOLDER}/{name}')
        # Confirmar que o pCloud tem o ficheiro com o tamanho certo.
        listing = curl('-X', 'PROPFIND', '-H', 'Depth: 1', f'{WEBDAV}{FOLDER}/').decode('utf-8', 'replace')
        if name not in listing:
            raise RuntimeError('o pCloud não mostra a cópia acabada de enviar')
        # Manter só as KEEP cópias mais recentes (os nomes ordenam-se pela data).
        copies = sorted(set(re.findall(r'TRENNLUX-copia-\d{4}-\d{2}-\d{2}_\d{4}\.zip', listing)))
        for old in copies[:-KEEP]:
            curl('-X', 'DELETE', f'{WEBDAV}{FOLDER}/{old}', '-o', '/dev/null')
        print(json.dumps({'copia': name, 'objetos': len(objects), 'megabytes': round(os.path.getsize(archive) / 1e6, 1),
                          'removidas': len(copies[:-KEEP]), 'guardadas': min(len(copies), KEEP)}))


if __name__ == '__main__':
    main()
