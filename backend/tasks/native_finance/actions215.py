"""Only admitted, store-scoped books. Financial clues are never receipts."""
import re
from .policy215 import policy
from .ledger215 import ledger
from .link215 import link
from .xlsx import ReportError


def extract(market, store, books, preview, positions):
    from . import wb215, ozon215, ym215
    parser = {'wildberries':wb215, 'ozon':ozon215, 'yandex':ym215}.get(market)
    if not parser or not store:
        return None
    try:
        rows = parser.evidence(books, preview)
        refs = []
        direct = []
        for r in rows:
            ref = r.get('ref')
            if ref and positions:
                ref = re.sub(r'(XLSX №|[Фф]айл )(\d+)(?= · лист |, лист )',
                             lambda m:m[1]+str(positions[int(m[2])]),ref)
            if ref and len(refs)<4 and ref not in refs:
                refs.append(ref)
            if r['kind'] in ('receipt','transfer'):
                direct.append(dict(r, market=market, store=store, ref=ref))
        return dict(message=policy(market,rows), refs=refs, direct=direct)
    except (ReportError, ValueError, KeyError, TypeError, IndexError, ArithmeticError):
        return dict(message='Сверьте строки и номер поставки в исходном документе.', refs=[], direct=[])


def reconcile(history, market, store, evidence, clues, asof):
    # Direct events never generate profit. Only matched financial controls do.
    rows = [r for r in (clues or {}).get('direct',[])
            if isinstance(r.get('day'),str) and r['day']<=asof]
    journal = ledger(history)
    for item in journal:
        events = evidence.get(item['sku'],{}).get('events',[])
        qty = {e['qty'] for e in events if e.get('batch')==item['batch']
               and type(e.get('qty')) is int and e['qty']>0}
        if len(qty)==1:
            item['arrival215']=link(dict(item,market=market,store=store,qty=qty.pop()),rows)
    return journal
