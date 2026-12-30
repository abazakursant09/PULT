from test_history203 import financial, inventory, read, book, _rows
from tasks.native_finance.buy208 import enrich
from tasks.native_finance.portfolio204 import reprice


def test_full_ym_xlsx():
    sheets=[]
    for d in range(1,32):
        rows=_rows()
        rows[1][1]=f'2026-05-{d:02}'
        rows[3][3:]=[1,0,1]
        rows[4][3:]=[0,0,0]
        sheets.append(rows)
    view=read('yandex',financial('yandex')+[book(*sheets[:16]),book(*sheets[16:])])
    report=view['signals']['portfolio']
    view['revision']='r'
    memory=dict(version=1,prices=[dict(sku='test-sku',period='2026-05',revision='r',price='1',pack='1',qty='4')],
                expenses={'2026-05':dict(values=['3','2'],revision='r',complete=True)})
    reprice(report,'r',memory['prices'])
    enrich(view,memory)
    row=report['items'][0]['buy208']
    assert (row['gain'],row['needed'],row['limit'],row['cover'])==(200,4,2,7),row
    view['revision']='new'
    enrich(view,memory)
    assert report['items'][0]['buy208']['gain'] is None
    assert report['items'][0]['buy208']['limit'] is None


def test_surplus():
    for skip in [0,10]:
        view=read('ozon',financial('ozon')+inventory('ozon',skip))
        enrich(view,{})
        row=next(i for i in view['signals']['portfolio']['items'] if i['sku']=='42')
        assert row['buy208']['limit']==(None if skip else 0)


def test_native_count():
    from test_unit208 import snapshot
    from tasks.native_finance.unit208 import unit
    report,audit,memory=snapshot()
    report['items'][0]['sold']=3
    audit['items'][0]['qty']=3
    memory['prices'][0]['qty']=None
    assert unit(report,audit,memory,'r',{})['A']['gain']==3

