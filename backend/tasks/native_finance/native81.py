"""Derived SKU evidence from already admitted financial files. Not a second ledger."""
from .xlsx import ReportError


def project(market,view,books):
    from . import wb81,ozon81,ym81
    try:
        adapter={'wildberries':wb81,'ozon':ozon81,'yandex':ym81}[market]
        rows=adapter.project81(view,books)
        evidence={}
        for row in rows:
            sku,p=row['sku'],row['period']
            if not sku or p not in view['intake']['periods'] or not row['refs']:
                raise ValueError('identity')
            if any(row.get(k) is not None and (type(row[k]) is not int or abs(row[k])>2**53-1)
                   for k in ('net','sales','logistics','ads','refunds','qty','stock','pack')):
                raise ValueError('numeric')
            if evidence.setdefault((sku,p),row)!=row:
                raise ValueError('conflict')
        return list(evidence.values())
    except (ArithmeticError,ValueError,TypeError,KeyError,IndexError,ReportError):
        return []


def timeline(windows):
    # Most recent accepted comparison owns both of its periods, including removed SKUs.
    result=[]
    covered=set()
    for window in windows:
        result.extend(r for r in window.get('native81',[]) if r['period'] not in covered)
        covered.update(window['periods'])
    return result
