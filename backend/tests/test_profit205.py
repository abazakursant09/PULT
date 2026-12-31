from test_history203 import financial, inventory, read
from tasks.native_finance.profit205 import calculate, describe
from tasks.native_finance import discount205, holding205


def test_confirmed_ym():
    view = read('yandex', financial('yandex')+inventory('yandex'))
    report, audit = view['signals']['portfolio'], view['itemAudit']
    memory = dict(prices=[dict(sku='test-sku',period='2026-05',revision='rev',
                               price='8',pack='1',qty='1')],
                  expenses={'2026-05':dict(values=['3','2'],revision='rev',complete=True)})
    items, gap = calculate(report,audit,memory,'rev',{})
    assert not gap and items[0]['profit']==400
    assert '4,00' in describe(items)[0]
    assert calculate(report,audit,memory,'new',{})[0] is None
    memory['expenses']['2026-05']['complete']=False
    assert calculate(report,audit,memory,'rev',{})[0] is None


def test_incomplete_cannot_be_profit():
    for m in ['wildberries','ozon']:
        v=read(m,financial(m)+inventory(m))
        assert not calculate(v['signals']['portfolio'],v['itemAudit'],{},'r',{})[0]


def test_browser_values():
    item=dict(sku='42',market='ozon',extra=10,price=15000,offer=14000,cost=9000,
              fee_bps=1000,variable=1000,storage=18000)
    assert discount205.assess(item)['floor']==13001
    assert holding205.assess(item)['delta']==9000
    assert holding205.assess(dict(item,offer=13000))['delta']==0
    assert holding205.assess(dict(item,offer=13001))['delta']==10
    assert holding205.assess(dict(item,storage=None))['delta'] is None


def test_closed_weeks_and_missing_revision():
    from tasks.native_finance.profit205 import four_weeks
    windows=[]
    memory=dict(prices=[],expenses={})
    for day in (1,8,15,22):
        period=f'2024-01-{day:02}/2024-01-{day+6:02}'
        rev=str(day)
        owner=dict(covered=True,period=period,shared=0)
        items=[dict(sku=sku,amount=amount,delivery=50,qty=1,period=period,fees={})
               for sku,amount in [('AX',1100),('Loss',100)]]
        windows.append(dict(market='wildberries',revision=rev,itemAudit=dict(items=items,owner=owner)))
        memory['expenses'][period]=dict(revision=rev,complete=True,values=['0','0'])
        for item in items:
            memory['prices'].append(dict(sku=item['sku'],period=period,price='2',pack='1',revision=rev))
    result=four_weeks(windows,memory,{},'2024-01-28')
    assert result[0]['profit']==3400 and result[1]['profit']==-600
    text=' '.join(describe(result))
    assert 'ABC: A' in text and 'X за 4' in text and 'кандидат на вывод' in text
    assert not four_weeks(windows[1:],memory,{},'2024-01-28')
    windows[1]['revision']='corrected'
    assert not four_weeks(windows,memory,{},'2024-01-28')
