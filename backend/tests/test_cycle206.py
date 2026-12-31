from tasks.native_finance.cycle206 import suggest, settle


def test_clearance_to_purchase():
    for market in ('ozon','wildberries','yandex'):
        key=dict(store='shop',market=market,sku='42',promo='sale')
        row=dict(sku='42',market=market,stock=12,sold=2,days=30,horizon=30,extra=10,cost=9000)
        report=dict(items=[row],end='2026-04-30')
        terms=[dict(key,start='2026-05-01',end='2026-05-30',price=15000,bps=1000,variable=1000,storage=18000)]
        samples=[dict(key,price=p,available=True,start=d,units=n,days=7)
                 for d in ['2026-04-01','2026-04-08'] for p,n in [(14000,5)]]
        assert not suggest(report,'other',terms,samples)
        assert not suggest(report,'shop',terms,samples[:1])
        assert not suggest(report,'shop',terms,[samples[0],dict(samples[1],available=False)])
        assert not suggest(report,'shop',terms,[samples[0],dict(samples[1],start='2026-05-03')])
        slow=[dict(s,price=14500,units=1,start=d) for s,d in zip(samples,['2026-04-15','2026-04-22'])]
        plan,=suggest(report,'shop',terms,samples+slow)
        assert (plan['days'],plan['price'],plan['delta'])==(14,14000,9000)
        actual=dict(plan,revision='r2',net=25000,complete=True)
        args=dict(free=80000,reserve=30000,committed=20000,settled=35000,options=[
            dict(sku='B',cost=8000,limit=5,gain=1500,confirmed=True),
            dict(sku='C',cost=6000,limit=1,gain=900,confirmed=True)])
        result=settle(plan,actual,**args)
        assert result['result']==dict(delta=8000,variance=-1000)
        assert result['purchase']==dict(orders={'B':3,'C':1},spent=30000,gain=5400)
        assert settle(plan,dict(actual,store='other'),**args) is None
        assert settle(plan,actual,**dict(args,settled=0))['purchase']['spent']==0
        assert settle(plan,actual,**dict(args,settled=None))['purchase'] is None
