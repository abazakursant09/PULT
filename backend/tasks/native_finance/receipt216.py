"""Offline, scoped receipt checks. Never treat a financial posting as an arrival."""
from decimal import Decimal
from hashlib import sha256
import json
from .archive216 import history
from .balance216 import balance
from .parse216 import cells
from .xlsx import read_xlsx, ReportError

WB = dict(barcode='Баркод',sku='Артикул WB',planned='Запланированно',
          packed='В упаковке',received='Принято складом')
SCOPE = ('market','store','batch','sku')


def count(v):
    if isinstance(v,str) and v.isascii() and v.isdecimal() and len(v)<=9:
        return int(v)
    if type(v) in (int,Decimal) and 0<=v<=999999999 and int(v)==v:
        return int(v)
    raise ReportError('Проверьте целое количество в отчёте сверки.')


def wb_rows(raw, channel, admission):
    """admission belongs to the trusted local registry, never to worksheet cells."""
    if (not channel or admission.get('channel')!=channel or admission.get('market')!='wildberries'
            or admission.get('sha256')!=sha256(raw).hexdigest() or admission.get('final') is not True
            or not all(type(admission.get(k)) is str and admission[k].strip() for k in ('store','batch','day','doc'))):
        raise ReportError('Не подтверждены магазин, поставка или источник отчёта WB.')
    sheets=read_xlsx(raw)
    if len(sheets)!=1:
        raise ReportError('Проверьте состав листов отчёта сверки WB.')
    data=cells(sheets[0],WB)
    if data is None:
        data=cells(sheets[0],dict(WB,planned='Запланировано'))
    if not data:
        raise ReportError('Нужен отчёт сверки WB с колонкой «Принято складом».')
    seen=set()
    out=[]
    for row in data:
        sku,code=str(row['sku']).strip(),str(row['barcode']).strip()
        if not sku.isascii() or not sku.isdecimal() or not code or code in seen:
            raise ReportError('Сверьте артикул WB и уникальность баркода.')
        seen.add(code)
        out.append(dict(market='wildberries',store=admission['store'],batch=admission['batch'],
                        doc=admission['doc'],day=admission['day'],final=True,sku=sku,
                        line=row['line'],qty=count(row['received']),packed=count(row['packed']),
                        planned=count(row['planned']),ref=f"Отчёт сверки WB · строка {row['line']}"))
    return out


def record(db,channel,plan,rows):
    """Replace a whole verified set. No addition across cumulative document versions."""
    if plan not in history(db,channel):
        raise ValueError('Unregistered plan')
    result=balance(plan,rows)
    if result['received'] is not None:
        finals={r['doc'] for r in rows if r['final']}
        last=max((r['day'] for r in rows if r['final']),default=None)
        if len(finals)>1 or (last and any(r['day']>last for r in rows)):
            result=dict(status='conflict',received=None,delta=None,late=None)
        else:
            result['refs']=list(dict.fromkeys(r['ref'] for r in rows))[:8]
            if rows and all('packed' in r for r in rows):
                packed={(r['doc'],r['line']):r['packed'] for r in rows}
                result['packed']=sum(packed.values())
    db.execute("""CREATE TABLE IF NOT EXISTS receipts216(
        channel NOT NULL,market TEXT,store TEXT,batch TEXT,sku TEXT,payload TEXT NOT NULL,
        PRIMARY KEY(channel,market,store,batch,sku))""")
    db.execute('INSERT OR REPLACE INTO receipts216 VALUES(?,?,?,?,?,?)',
               (channel,*(plan[k] for k in SCOPE),json.dumps(result)))
    return result


def mapped_rows(raw,meta,columns):
    """An independently verified layout, never autodetected from generic labels."""
    if set(columns)!={'batch','sku','received','day','doc'}:
        raise ReportError('Нет проверенной схемы акта.')
    sheets=read_xlsx(raw)
    if len(sheets)!=1:
        raise ReportError('Проверьте состав листов акта.')
    data=cells(sheets[0],columns)
    if not data:
        raise ReportError('Форма акта не подтверждена.')
    seen=set()
    for row in data:
        day=sheets[0].source_date(row['day'])
        sku=str(row['sku']).strip()
        if (not sku or sku in seen or day!=meta['day'] or str(row['batch'])!=meta['batch']
                or str(row['doc'])!=meta['doc']):
            raise ReportError('Проверьте номер, дату и строки акта.')
        seen.add(sku)
        yield dict(market=meta['market'],store=meta['store'],batch=meta['batch'],doc=meta['doc'],
                   sku=sku,day=day,qty=count(row['received']),final=meta['final'],line=row['line'],
                   ref=f"Акт {meta['doc']} · строка {row['line']}")


def accept(db,channel,plan,documents,registry,layouts=None):
    """Caller supplies independently admitted documents, never user-authored metadata."""
    rows=[]
    try:
        seen={}
        for raw,meta in documents:
            verified=registry.lookup(raw,plan['market'],plan['store'])
            market=plan['market']
            if (not verified or verified.export_ref!=meta['export_ref'] or channel!=meta['channel']
                    or any(meta.get(k)!=plan[k] for k in ('market','store','batch'))
                    or not any(p[:10]<=meta['day']<=p[11:] for p in verified.periods)
                    or meta['form']!={'wildberries':'wb-reconciliation','ozon':'ozon-counted-act',
                                     'yandex':'ym-secondary-act'}[market]):
                raise ReportError('Магазин или поставка не совпадают.')
            if meta['doc'] in seen:
                if seen[meta['doc']]!=(verified.digest,meta):
                    raise ReportError('Разные версии акта.')
                continue
            seen[meta['doc']]=(verified.digest,meta)
            if len(seen)>1:
                raise ReportError('Два сводных акта нельзя складывать.')
            data=(wb_rows(raw,channel,meta) if market=='wildberries'
                  else mapped_rows(raw,meta,(layouts or {})[meta['form']]))
            rows.extend(r for r in data if r['sku']==plan['sku'])
    except (ValueError,ArithmeticError,KeyError,TypeError):
        return record(db,channel,plan,[{}])
    return record(db,channel,plan,rows)


def report(db,channel,market,store):
    available=db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='receipts216'").fetchone()
    result=[]
    for plan in history(db,channel):
        if (plan['market'],plan['store'])!=(market,store):
            continue
        row=available and db.execute("""SELECT payload FROM receipts216
           WHERE channel=? AND market=? AND store=? AND batch=? AND sku=?""",
           (channel,*(plan[k] for k in SCOPE))).fetchone()
        summary=json.loads(row[0]) if row else dict(status='missing')
        result.append(dict(sku=plan['sku'],batch=plan['batch'],qty=plan['qty'],**summary))
    return result
