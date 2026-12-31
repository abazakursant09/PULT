"""A diagnostic projection of admitted financial books, not a second ledger."""
from hashlib import sha256
from .xlsx import ReportError


def checked(rows, periods):
    unique = {}
    for row in rows:
        if not isinstance(row,dict) or row.get('period') not in periods:
            raise ValueError('period')
        sku = row.get('sku')
        key = row.get('key')
        if not isinstance(sku,str) or not sku.strip() or not isinstance(key,str) or not key.strip():
            raise ValueError('identity')
        reason = row.get('reason')
        if reason is not None and not isinstance(reason,str):
            raise ValueError('cause')
        code = sha256(key.encode('utf-8')).hexdigest()
        item = dict(key=code, sku=sku, period=row['period'], reason=reason)
        for field in ('refund','reverse','compensation'):
            value = row[field]
            if value is not None and (type(value) is not int or abs(value)>2**53-1
                                      or (field!='compensation' and value<0)):
                raise ValueError('money')
            item[field]=value
        for field in ('refs','missing'):
            if not isinstance(row[field],list) or not all(isinstance(x,str) for x in row[field]):
                raise ValueError('evidence')
            item[field]=row[field]
        if not item['refs']:
            raise ValueError('references')
        index = code
        if index in unique and unique[index]!=item:
            raise ValueError('duplicate')
        unique[index]=item
    return list(unique.values())


def project(market,view,books):
    from . import wb75,ozon75,ym75
    adapter = dict(wildberries=wb75,ozon=ozon75,yandex=ym75)[market]
    try:
        rows = adapter.project75(view,books)
        return dict(rows=checked(rows,view['intake']['periods']))
    except (ArithmeticError,ValueError,TypeError,KeyError,IndexError,ReportError):
        return dict(rows=[],issue='Не удалось однозначно связать возвраты с периодом, товаром и операциями. Сверьте исходные строки.')

