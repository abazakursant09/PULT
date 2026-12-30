import pytest
from tasks.native_finance.promo_cycle import cycle
from tasks.native_finance.pilot_report import fingerprint
from tasks.native_finance.sku_promo_plan_fact import FACT_KINDS

ZERO="0,00 ₽"
PRICE="100,00 ₽"
COST="20,00 ₽"


def add_cycle(snapshots,extras):
    key=("ozon","7100")
    periods=snapshots[key]["scope"][2]
    party=dict(market=key[0],store=key[1],sku="A")
    def data(period,campaign):
        start,end=period.split("/")
        s=dict(sku=dict(**party,period=period,basis="gross"),campaign=campaign,start=start,end=end)
        plan=dict(scope=s,sold=1,unit_price=100,returns=0,commission=0,forward=0,reverse=0,ads=0,other=0,total=100,ref="План · 1")
        events=[dict(scope=s,key=campaign,kind="sale",day=start,position="pos",amount=100,ref="Выкуп · 2",units=1)]
        checks=[dict(scope=s,kind=k,keys=[campaign] if k=="sale" else [],amount=100 if k=="sale" else 0,
                     ref="Контроль · "+k) for k in FACT_KINDS]
        return dict(plan=plan,events=events,checks=checks,cutoff=end,total=100,ref="Синтетический контроль")
    origin=data(periods[0],"first")
    actual=data(periods[1],"repeat")
    start,end=periods[1].split("/")
    terms=dict(sku="A",period=periods[0],campaign="first",nextStart=start,nextEnd=end,refs=["Условия · 2"],
        pastCost=COST,price=PRICE,cap=PRICE,support=ZERO,unitCost=COST,otherPerBuyout=ZERO,fixed=ZERO,
        commissionBps=0,feeBase="buyer",retained=1,stock=1)
    frozen=dict(**party,campaign="repeat",period=periods[1],sourceCampaign="first",sourcePeriod=periods[0],
                kind="repeat",price=PRICE,target="+80,00 ₽",ref="Решение · 2")
    sales=[dict(scope=actual["plan"]["scope"],sale="repeat",price=100,unit_cost=20,ref="Себестоимость · 2")]
    window=dict(id="demo",end="2026-06-07",charges=[],ref="План поставки",**{"from":"2026-06-01"})
    route=dict(**party,id="oz-1",priorCampaign="repeat",priorPeriod=periods[1],price=PRICE,cap=PRICE,
        cost=COST,support=ZERO,other=ZERO,fixed=ZERO,budgetUse=COST,commissionBps=0,feeBase="buyer",
        units=1,base=1,low=1,end=window["end"],arrival=window["from"],fees=[],ref="Маршрут",**{"from":window["from"]})
    extras[key].update(evidence=dict(promotions=[dict(**origin,terms=terms)]),
        sources={m:fingerprint(s["scope"]) for (m,_),s in snapshots.items()},
        cycles=[dict(origin=origin,actual=actual,terms=terms,frozen=frozen,sales=sales)],
        allocation=dict(**window,budget=COST,pools=[dict(id="p",units=2,reserve=1,ref="Склад")],
                        links=[dict(**party,poolId="p",ref="Связь")],options=[route],current=[]),
        allocationActual=dict(**window,routeIds=["oz-1"],target="+80,00 ₽",rows=[
            dict(**party,id="oz-1",batch="B",received=1,result="75,00 ₽",budgetUse=COST,ref="Факт",linkRef="Партия")]))
    for k in snapshots:
        snapshots[k]['supplements']=extras[k]


def test_cycle_scope(tmp_path):
    from test_pilot_report import inputs
    _,shops,funds,extras=inputs(tmp_path)
    add_cycle(shops,extras)
    key=("ozon","7100")
    def run():
        return cycle(shops,funds['owner'],key)
    row=run()['skuPromoFollowup'][0]
    assert row['origin']['status']=='verified' and row['outcome']['status']=='executed',row
    extras[key]['cycles'][0]['sales']=[]
    assert run()['skuPromoFollowup'][0]['outcome']['status']=='hold'
    extras[key]['sources']['ozon']='stale'
    with pytest.raises(ValueError):
        run()
