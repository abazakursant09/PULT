import pytest
from test_history203 import read,book
from tasks.native_finance.quality76 import TITLE,FIELDS,digest,link,ReportError
from test_ozon75 import _month,SALES,RETURNS


def bundle(kind,change=None):
    if kind=='ozon':
        market='ozon'
        def month(m,n):
            ops=[]
            for i in range(n):
                post=f'P-{m}-{i}'
                ops.extend([(post,*SALES[0][1:]),(post,*RETURNS[0][1:]),(post,*RETURNS[1][1:3],-15)])
            return _month(m,'31',ops)
        docs=[month('07',4),month('08',3)]
    elif kind=='wb':
        from test_wb75 import full75
        docs=full75()
        market='wildberries'
    else:
        from test_ym75 import full75
        docs=full75()
        market='yandex'
    store='910703' if kind=='ym' else '7100'
    view=read(market,docs)
    rows=[[TITLE,market,store,digest(docs)],FIELDS]
    periods=sorted(set(r['period'] for r in view['returns75']['rows']))
    for period in periods:
        returns=[r for r in view['returns75']['rows'] if r['period']==period]
        for i,r in enumerate(returns):
            bad=i<len(returns)-1
            cause=r['reason'] or ('Повреждена упаковка' if bad else 'Не подошёл размер')
            rows.append([r['key'],period,r['sku'],'А-12' if bad else 'Б-17','Фабрика А' if bad else 'Фабрика Б',
                         10 if bad else (40 if kind=='ozon' and period==periods[-1] else 30),cause,
                         cause if bad else '—',2000 if bad else 0,0 if bad else 500,500 if bad else 0,
                         'да' if bad else 'нет',1200,min(2,len(returns)),900,1,5000,2,9000,len(returns)])
    if change:
        change(rows)
    return market,store,view,docs,book(rows)


@pytest.mark.parametrize('kind',['ozon','wb','ym'])
def test_link(kind):
    m,s,v,d,a=bundle(kind)
    linked=link(v,m,s,d,a)
    assert len(linked)==(7 if kind=='ozon' else 2)
    if kind=='ozon':
        assert sum(r['reverse']+r['damage']+r['markdown']-r['reimbursed'] for r in linked if '2026-08' in r['period'])==8000
    with pytest.raises(ReportError):
        link(v,m,s,d+[a],a)


@pytest.mark.parametrize('change',[lambda r:r.append(r[-1]),lambda r:r.pop(),lambda r:r[2].__setitem__(9,123),
    lambda r:r[2].__setitem__(5,0),lambda r:r[2].__setitem__(2,'wrong'),lambda r:r[2].__setitem__(10,99999)])
def test_conflicts(change):
    m,s,v,d,a=bundle('ozon',change)
    with pytest.raises(ReportError):
        link(v,m,s,d,a)
