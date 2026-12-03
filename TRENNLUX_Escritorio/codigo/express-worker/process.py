"""Private Contabilidade Express queue consumer. Credentials arrive on stdin."""
import csv
import hashlib
import io
import json
import os
import re
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlencode, urlparse

import fitz
from urllib import error, request
from PIL import Image, ImageOps


class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


class Worker:
    def __init__(self, origin, token):
        self.base = origin.rstrip('/') + '/express-worker/'
        if urlparse(origin).scheme != 'https' and urlparse(origin).hostname not in ('localhost', '127.0.0.1'):
            raise ValueError('HTTPS obrigatório')
        self.client = request.build_opener(NoRedirect())
        # A Cloudflare recusa o agente predefinido do Python (erro 1010).
        self.headers = {'User-Agent': 'TRENNLUX-Express/1.0', 'OAI-Sites-Authorization': 'Bearer ' + token,
                        'X-Express-Worker': hashlib.sha256(('trennlux-express/v1:' + token).encode()).hexdigest()}
        # Alojamento próprio: a chave das automações segue no cabeçalho X-Trennlux-Token
        # (nas tarefas agendadas é o proxy da sessão que a acrescenta).
        if len(token) == 64 and all(c in '0123456789abcdef' for c in token):
            self.headers['X-Trennlux-Token'] = token

    def call(self, route, payload=None, lease=None, stream=False):
        headers = dict(self.headers)
        data = None
        if lease:
            headers['X-Express-Lease'] = lease
        if payload is not None:
            headers['Content-Type'] = 'application/json'
            data = json.dumps(payload).encode()
        req = request.Request(self.base + route, headers=headers, data=data)
        for i in range(3):
            try:
                response = self.client.open(req, timeout=60)
                if stream:
                    return response
                with response:
                    return json.load(response)
            except error.HTTPError as exc:
                if exc.code < 500 or i == 2:
                    raise
            except (error.URLError, TimeoutError, ConnectionError):
                if i == 2:
                    raise
            time.sleep(1+i)

    def file(self, job, lease, item):
        file_id = item['id']
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / ('original' + Path(item['name']).suffix.lower())
            with self.call(f'file/{job}/{file_id}', lease=lease, stream=True) as res, target.open('wb') as out:
                while chunk := res.read(256 * 1024):
                    out.write(chunk)
            with Document(target) as doc:
                self.call('begin/'+job, {'file': file_id, 'count': doc.count}, lease)
                done = set(item['done'])
                batch, words_count, last = [], 0, time.monotonic()
                for n in range(1, doc.count+1):
                    if n in done:
                        continue
                    page = doc.page(n, item.get('kind') == 'support')
                    batch.append(page)
                    words_count += len(page['words'])
                    if len(batch) >= 8 or words_count > 12000 or time.monotonic()-last >= 4 or page['ocr']:
                        self.call('pages/'+job, {'file': file_id, 'pages': batch}, lease)
                        batch, words_count, last = [], 0, time.monotonic()
                if batch:
                    self.call('pages/'+job, {'file': file_id, 'pages': batch}, lease)

    def process(self, job):
        task = self.call('claim/'+job, {})
        if task['state'] != 'claimed':
            return task['state']
        lease = task['lease']
        for item in task['files']:
            try:
                self.file(job, lease, item)
            except (error.URLError, TimeoutError, ConnectionError):
                raise
            except Exception as exc:
                if isinstance(exc, fitz.FileDataError):
                    message = 'O ficheiro está danificado ou tem um formato ilegível.'
                elif isinstance(exc, subprocess.TimeoutExpired):
                    message = 'O OCR excedeu o tempo disponível para a página.'
                else:
                    message = str(exc)[:200] or 'Erro ao abrir o original.'
                self.call('failure/'+job, {'file': item['id'], 'error': message}, lease)
        names = self.call('candidates/'+job, lease=lease)['names']
        with ThreadPoolExecutor(max_workers=4) as pool:
            external = [r for r in pool.map(public_company, names) if r]
        return self.call('complete/'+job, {'external': external}, lease)['state']

    def drain(self):
        self.call('recover', {})
        cursor, results = None, {}
        while True:
            queued = self.call('ready' + ('?'+urlencode({'cursor': cursor}) if cursor else ''))
            for job in queued['ids']:
                try:
                    state = self.process(job)
                except (error.URLError, TimeoutError, ConnectionError) as exc:
                    state = 'interrupted'
                    print('Processamento interrompido:', type(exc).__name__, file=sys.stderr)
                results[state] = results.get(state, 0)+1
            cursor = queued.get('cursor')
            if not cursor:
                return results


def public_company(name):
    """Only an isolated legal entity name is sent. The result provides review context."""
    try:
        params = urlencode({'action': 'wbsearchentities', 'format': 'json', 'language': 'de',
                            'uselang': 'de', 'search': name, 'limit': 4})
        req = request.Request('https://www.wikidata.org/w/api.php?' + params, headers={'User-Agent': 'Trennlux-Escritorio/1.0'})
        with request.urlopen(req, timeout=4) as res:
            matches = [x for x in json.load(res).get('search', []) if x.get('description') and
                       any(str(label).casefold()==name.casefold() for label in
                           [x.get('label'), x.get('match',{}).get('text'), *(x.get('aliases') or [])])]
        if len(matches)==1:
            return {'name': name, 'qid': matches[0]['id'], 'description': matches[0]['description']}
    except (ValueError, KeyError, error.URLError, TimeoutError, ConnectionError):
        pass
    return None


class Document:
    def __init__(self, path):
        self.pdf = self.image = None
        if path.suffix.lower()=='.pdf':
            self.pdf = fitz.open(path)
            if self.pdf.needs_pass:
                self.pdf.close()
                raise ValueError('PDF protegido por palavra-passe.')
            self.count = len(self.pdf)
        else:
            self.image = Image.open(path)
            self.count = getattr(self.image, 'n_frames', 1)
        if not 1 <= self.count <= 30000:
            self.__exit__(None,None,None)
            raise ValueError('Número de páginas inválido.')

    def __enter__(self):
        return self

    def __exit__(self, *_):
        if self.pdf is not None: self.pdf.close()
        if self.image is not None: self.image.close()

    def page(self, number, support=False):
        if self.pdf is not None:
            page = self.pdf[number-1]
            words = [{'t': t, 'x': round(x,1), 'y': round((y+b)/2,1), 'h': round(b-y,1), 'w': round(a-x,1)}
                     for x,y,a,b,t,*_ in page.get_text('words')]
            text = ' '.join(w['t'] for w in words)
            image_area=sum(abs(fitz.Rect(block['bbox']).get_area()) for block in page.get_image_info())
            native = len(text.strip()) >= 25 and (image_area < page.rect.get_area()*.45 or
                     (len(words)>30 and re.search(r'[.,]\d{2}\b',text) and re.search(r'\d[./-]\d',text)))
            if native:
                return {'number': number, 'words': words, 'ocr': False, 'confidence': 100}
            scale = min(3, 2900/max(page.rect.width,page.rect.height))
            pix = page.get_pixmap(matrix=fitz.Matrix(scale,scale), colorspace=fitz.csGRAY)
            data = pix.tobytes('png')
        else:
            self.image.seek(number-1)
            with ImageOps.exif_transpose(self.image).convert('L') as im:
                im.thumbnail((3100,3100))
                buf = io.BytesIO()
                im.save(buf, format='PNG')
                data = buf.getvalue()
        args = ['tesseract','stdin','stdout','-l',os.getenv('EXPRESS_OCR_LANG','deu+eng'),'--psm','6','tsv']
        res = subprocess.run(args,input=data,capture_output=True,timeout=70,check=True)
        words, scores = [], []
        for v in csv.DictReader(res.stdout.decode('utf-8','replace').splitlines(), delimiter='\t', quoting=csv.QUOTE_NONE):
            if v['level']!='5' or not (v.get('text') or '').strip():
                continue
            h=int(v['height'])
            words.append({'t':v['text'],'x':int(v['left']),'y':int(v['top'])+h/2,'h':h,'w':int(v['width'])})
            scores.append(float(v['conf']))
        return {'number':number,'words':words,'ocr':True,'confidence':round(sum(scores)/len(scores),1) if scores else 0}


if __name__=='__main__':
    config=json.load(sys.stdin)
    result=Worker(config['origin'],config['token']).drain()
    print(json.dumps(result))
    if result.get('interrupted'): sys.exit(1)
