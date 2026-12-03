"""End-to-end check with isolated synthetic data. Input: origin and token via stdin."""
from pathlib import Path
from urllib import request
import argparse
import io
import json
import os
import sys
import uuid
import fitz
from process import Worker


def sample():
    doc=fitz.open()
    for n in range(20):
        page=doc.new_page(width=620,height=780)
        def line(y,parts):
            for x,t in parts:
                page.insert_text((x,y),t,fontsize=11)
        line(28,[(26,'Data'),(125,'Descricao'),(400,'Debito'),(478,'Credito'),(555,'Saldo')])
        for k in range(25):
            i=n*25+k
            label=['Diesel','Kontogebuhr','Barbezug','Dienstleistung','Bareinzahlung'][i%5] if i<475 else 'Operacao sem detalhe'
            incoming=i<475 and i%5 in (3,4)
            line(57+k*27,[(26,f'{i%28+1:02d}.11.2026'),(125,label),(478 if incoming else 400,f'{1+i}.25')])
    # Replace one page with a raster image of the same data.
    bitmap=doc[0].get_pixmap(matrix=fitz.Matrix(2.5,2.5)).tobytes('png')
    doc.delete_page(0)
    page=doc.new_page(pno=0,width=620,height=780)
    page.insert_image(page.rect,stream=bitmap)
    content=doc.tobytes(deflate=True)
    doc.close()
    return content


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('action',choices=['start','interrupt','drain','read','clear'])
    parser.add_argument('--state',required=True)
    args=parser.parse_args()
    config=json.load(sys.stdin)
    client=Worker(config['origin'],config['token'])
    statefile=Path(args.state)
    state={} if args.action=='start' else json.loads(statefile.read_text())
    if args.action=='start':
        state['probe']=str(uuid.uuid4())
    prefix='probe/'+state['probe']+'/'
    def url(endpoint):
        return prefix+endpoint+('?project='+state['project'] if state.get('project') else '')
    def edit(action,**data):
        r=client.call(url('api'),{'action':action,'rev':state.get('rev',''),**data})
        state.update(rev=r['rev'],project=r['project']['id'])
        return r['project']
    if args.action=='start':
        client.call(prefix+'init',{})
        edit('new',name='Ensaio isolado',year=2026,bank='Banco de ensaio',currency='CHF')
        raw=sample()
        req=request.Request(client.base+url('file/sample'),method='PUT',headers=client.headers,data=raw)
        with client.client.open(req,timeout=60) as r: assert json.load(r)['stored']
        edit('attach',file='sample',name='ensaio.pdf')
        project=edit('start')
        state.update(job=project['job']['id'])
        statefile.write_text(json.dumps(state))
        print(json.dumps({'state':project['job']['state'],'pages':0,'rows':0}))
    elif args.action=='interrupt':
        original=client.call
        def interrupted(route,*a,**kw):
            res=original(route,*a,**kw)
            if route.startswith('pages/'):
                print(json.dumps(res),flush=True)
                os._exit(73)
            return res
        client.call=interrupted
        print(client.process(state['job']))
    elif args.action=='drain':
        print(json.dumps({'state':client.process(state['job'])}))
    elif args.action=='read':
        p=client.call(url('api'))['project']
        rows=p['rows']
        auto=sum(bool(r.get('soll') and r.get('haben') and not r.get('review') and not r.get('classificationReview')) for r in rows)
        pg=p['files']['sample']['pages']
        print(json.dumps({'state':p['job']['state'],'pages':len(pg),'ocrPages':sum(v['ocr'] for v in pg.values()),'rows':len(rows),
                          'auto':auto,'pending':len(rows)-auto,'duplicates':len(rows)-len({(r['date'],r['cents'],r['description']) for r in rows}),
                          'errors':len(p['job'].get('failures',{}))}))
    else:
        print(client.call(prefix+'clear',{}))


if __name__=='__main__':
    main()
