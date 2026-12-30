"""Independent statement controls. Diagnostics never post a second charge."""
from collections import Counter
from .model import norm,single_header
from .item_bridge import cents
from . import ozon

def rub(n):
    return ('−' if n<0 else '')+str(abs(n)//100)+f',{abs(n)%100:02} ₽'

def ozon_notes(books):
    notes=[]
    for sheets in books.values():
        for sheet in sheets:
            check=ozon.reconcile_accruals(sheet)
            if not check:
                continue
            start,cols=single_header(sheet,(ozon._ID,ozon._BOOKED,ozon._GROUP,ozon._KIND))
            final=next(k for k,v in sheet.rows[start][1].items() if norm(v) in ozon._FINAL)
            parts=Counter()
            counts=Counter()
            for _,row in sheet.rows[start+1:]:
                group=norm(row.get(cols[ozon._GROUP]))
                kind=norm(row.get(cols[ozon._KIND]))
                if not group or not kind:
                    continue
                tag=('Реклама' if group=='продвижение и реклама' else
                     'Компенсации' if group in ('компенсации','компенсации и декомпенсации') or kind in ('компенсация','сторно компенсации') else
                     'Удержания' if group=='удержания' or kind in ('удержание','сторно удержания') else 'Остальные строки')
                parts[tag]+=cents(row[final])
                counts[tag]+=1
            if sum(counts.values())!=check.rows or sum(parts.values())!=cents(check.total):
                notes.append('Расхождение строк Ozon. Проверьте столбец итоговой суммы.')
                continue
            status=('Нет контрольной строки «Итого»' if check.reported_total is None else
                    'Итог XLSX совпал' if check.total==check.reported_total else
                    'Расхождение с итогом '+rub(cents(check.total)-cents(check.reported_total)))
            if not check.scope:
                status+=' · полнота периода не подтверждена'
            detail=' · '.join(f'{k}: {rub(parts[k])}' for k in ('Реклама','Удержания','Компенсации') if counts[k])
            _,span=ozon._coverage(sheet.rows[:start],monthly=False)
            period=f'{span[0]} — {span[1]}' if span else check.scope or 'Период не определён'
            notes.append(f'{period} · {status} · {check.rows} строк: {rub(cents(check.total))}. '+(detail or 'Отдельные строки рекламы, удержаний и компенсаций не найдены. Это не нулевой расход.'))
    return sorted(notes)

def ym_check(ledger,service,transactions,items,shared,missing,notes):
    # A payment for a service can settle a charge from another period.
    paid=sum(cents(v) for _,_,_,_,src,_,v,_,_ in transactions if src=='оплата услуг маркета')
    if any(src=='оплата услуг маркета' for _,_,_,_,src,_,_,_,_ in transactions):
        missing.add('платежи за услуги и период акта')
        notes.append('Оплата услуг: '+rub(paid)+'. Не списана второй раз. Сверьте период акта.')
    balance=cents(ledger.total)-paid-cents(service.total)
    allocated=sum(r['amount']-r['delivery']-sum(r['fees'].values()) for r in items)-sum(shared.values())
    diff=allocated-balance
    if diff:
        missing.add('контрольный итог ЯМ')
    for label,report in (('платежей',ledger),('услуг',service)):
        if report.reported_total is None or report.reported_total!=report.total:
            missing.add('итог '+label+' ЯМ')
    if not ledger.scope or ledger.scope!=service.scope:
        missing.add('период ЯМ')
    outcome=('расхождение '+rub(diff) if diff else
             'сверка неполная: '+', '.join(sorted(missing)) if missing else
             'строки загруженных документов сошлись до копейки.')
    notes.append('Сверка ЯМ · платежи '+rub(cents(ledger.total))+' · услуги '+rub(cents(service.total))+' · '+outcome)
    if any('Продвижение' in r['fees'] for r in items) or 'Продвижение' in shared:
        notes.append('Продвижение учтено в услугах. Повторно не списываем.')
    else:
        notes.append('В акте нет отдельной строки продвижения. Проверьте, нет ли отдельного счёта.')

