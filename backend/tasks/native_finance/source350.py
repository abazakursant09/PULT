"""Project only native, accepted report data into the shop's own revision."""
from . import wb321, ozon326, ym331


def project(market, view):
    adapter = {'wildberries': wb321, 'ozon': ozon326, 'yandex': ym331}.get(market)
    if adapter is None:
        return []
    try:
        rows = adapter.extract(view)
        if not isinstance(rows, list):
            raise ValueError()
        result = []
        for row in rows:
            item = {key: row[key] for key in ('sku','title','detail','action','amount','status')}
            if not isinstance(item['sku'], str) or item['status'] not in ('fact','hold','check'):
                raise ValueError()
            if not all(isinstance(item[k], str) and item[k].strip() for k in ('title','detail','action')):
                raise ValueError()
            amount = item['amount']
            if amount is not None and (type(amount) is not int or abs(amount)>2**53-1 or item['status']=='hold'):
                raise ValueError()
            result.append(item)
        return result
    except (KeyError,IndexError,TypeError,ValueError,ArithmeticError,AttributeError):
        return [dict(sku='',status='hold',amount=None,title='Не удалось сверить строки XLSX',
                     detail='Суммы этого разбора не показаны.',action='Проверьте форму отчёта и обязательные поля.')]

