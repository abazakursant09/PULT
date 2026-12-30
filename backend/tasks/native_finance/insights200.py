"""One projection per accepted store snapshot. No cross-upload fallback."""
import re
from . import campaign_bridge200, delivery_bridge200, funnel_bridge200
from .xlsx import ReportError

def project(market,store,books,preview,positions=None):
    return run_checks(market,store,books,preview,positions,(
        ('delivery',delivery_bridge200,'Сверьте маршрут, направление, тариф и строки доставки.'),
        ('campaign',campaign_bridge200,'Сверьте кампании, расходы, себестоимость и выкупы после возвратов.'),
        ('funnel',funnel_bridge200,'Проверьте этапы воронки для одного товара и периода.'),
    ))

def run_checks(market,store,books,preview,positions,adapters):
    def source(s):
        if not positions:
            return s
        # A duplicate in the middle must not shift references to later files.
        return re.sub(r'(XLSX №|Файл )(\d+)(?= · лист |, лист )',
                      lambda m:m[1]+str(positions[int(m[2])]),s)
    checks={}
    for name,adapter,hint in adapters:
        try:
            result=adapter.project(market,store,books,preview)
            status=result['status']
            lines=result['lines']
            refs=result['refs']
            if status not in ('ok','hold') or not isinstance(lines,list) or not lines or not isinstance(refs,list):
                raise ValueError
            if not all(isinstance(s,str) and s.strip() for s in lines+refs):
                raise ValueError
            if status=='ok' and not refs:
                raise ValueError
            checks[name]=dict(status=status, lines=[source(s) for s in lines[:12]],
                              refs=[source(s) for s in list(dict.fromkeys(refs))[:16]],
                              omitted=max(0,len(lines)-12))
        except (ReportError,ArithmeticError,ValueError,TypeError,KeyError,IndexError):
            checks[name]=dict(status='hold',lines=[hint],refs=[],omitted=0)
    return checks

