import json
from hashlib import sha256
from datetime import datetime, timezone, timedelta
from tasks.native_finance.owner_plan import scope
from tasks.native_finance.pilot_report import fingerprint
from tasks.native_finance.owner_watch import verified,Goal
from tasks.native_finance.summary_history import history
from test_delivery_watch import rounds,build_configured_intake_preview,ozon_accruals
import pytest


def periods(m):
    if m!='ozon':
        return rounds(m)
    dates=['2026-06-01/2026-06-30','2026-07-01/2026-07-31','2026-08-01/2026-08-31']
    books=[ozon_accruals(p[5:7],p[-2:],[(str(i+1),'Услуги доставки','Логистика',-100,42,'P'+str(i),None)]) for i,p in enumerate(dates)]
    return [(books[i:i+2],','.join(dates[i:i+2])) for i in [0,1]]


def evidence(period,i):
    end=period.split('/')[1]
    def proof(**values):
        return dict(verified=True,source='Синтетический контроль',**values)
    def closed(**values):
        return proof(complete=True,period=period,**values)
    spend=[3000,2100][i]
    purchases=[proof(id=str(n),charge='c'+str(n),revenue=5000,expenses=1000,cost=2000) for n in range(3)]
    ads=closed(campaigns=[proof(id='Поиск',spend=spend,control=spend,purchases=purchases,cutoff=end,controlSource='итог')])
    plan=proof(sku='A',promo='Сезон',qty=3,price=10000,gross=30000)
    price=10000+200*i
    fact=proof(sku='A',promo='Сезон',qty=3,price=price,returned=0,gross=price*3,
               support=0,commission=3000,delivery=900,back=0,refunds=0,other=0,
               credit=price*3,debit=3900,cost=18000,cutoff=end,controlSource='итог')
    offer=proof(sku='A',previous='Сезон',promo='Далее',price=10500,cap=11000,
                qty=4,stock=4,bps=1000,basis='price',cost=6000,expenses=300,returns=0,support=0,fixed=5000)
    stock=closed(batches=[proof(id='П-'+str(i+1),sku='A',closed=end,invested=30000,unitCost=6000,
                             netReceipts=32000-i*1500,control=32000-i*1500,received=5,sold=4-i,remaining=1+i)])
    rows=[proof(id=str(n),sku='A',sale='s'+str(n),returned=n<2-i,reason='Повреждение',reasonSource='акт',
                direct=200,back=300 if n<2-i else 0,reversal=0) for n in range(4)]
    return dict(ads=ads,price=closed(plan=plan,fact=fact,offer=offer),stock=stock,
                returns=closed(sku='A',reason='Повреждение',shipping=proof(complete=True,rows=rows,total=1400-i*300)))


def stage(m,bundle,i,registry,config):
    store='910703' if m=='yandex' else '7100'
    books,p=bundle
    dates=p.split(',')
    binding=scope(m,store,books,dates)
    extra=dict(owner='demo',binding=fingerprint(binding),outcomes=evidence(dates[-1],i))
    rows=[dict(market=m,shop=store,sha256=sha256(b).hexdigest(),periods=[dates[j*2//len(books)]],
               export_ref=f'file-{j}',review_ref=f'check-{j}',source='reviewed_cabinet_download') for j,b in enumerate(books)]
    registry.write_text(json.dumps(dict(version=1,exports=rows)))
    end=dates[-1].split('/')[1]
    snapshot=dict(owner='demo',id=m,scope=binding,supplements=extra,asOf=end,rows=[])
    config.write_text(json.dumps(dict(version=1,expires=(datetime.now(timezone.utc)+timedelta(days=1)).isoformat(),
        shops=[snapshot],funds=dict(owner='demo',asOf=end,stores={m:store}))))
    return binding,extra


@pytest.mark.parametrize('market',['wildberries','ozon','yandex'])
def test_outcome(tmp_path,market):
    db=tmp_path/'local.sqlite'
    samples=periods(market)
    key=('seller',market,market,'910703' if market=='yandex' else '7100')
    def save(i):
        files,p=samples[i]
        reg=tmp_path/'registry.json'
        binding,extra=stage(market,samples[i],i,reg,tmp_path/'sample.json')
        view=build_configured_intake_preview(market,key[-1],files,p,reviewed_path=reg)
        view['reviewedMetrics']=verified(binding,'demo',extra)
        return history(db,key,view,files)
    base=save(0)[0]
    for area in ('ads','price','stock','returns'):
        change=Goal(revision=base['revision'],area=area,target=600,mode='start')
        with pytest.raises(ValueError):history(db,('other',*key[1:]),change=change)
        history(db,key,change=change)
        with pytest.raises(ValueError):history(db,key,change=change)
    assert all('issue' in r for r in save(0)[0]['outcomes'].values())
    newer,old=save(1)
    assert {k:v['delta'] for k,v in old['outcomes'].items()}==dict(ads=900,price=600,stock=-1500,returns=500)
    assert history(db,key)==[newer,old]


@pytest.mark.parametrize('area,field',[('ads','campaigns'),('stock','batches'),('price','fact'),('returns','shipping')])
def test_isolated(area,field):
    scope_=('ozon','7100',('2026-06-01/2026-06-30','2026-07-01/2026-07-31'),('hash',))
    extra=dict(owner='a',binding=fingerprint(scope_),outcomes=evidence(scope_[2][-1],0))
    assert not verified(scope_,'b',extra)
    del extra['outcomes'][area][field]
    results=verified(scope_,'a',extra)
    assert len(results)==3 and area not in results


@pytest.mark.parametrize('which',['ads','stock','price','returns'])
def test_conflicting_controls(which):
    binding=('ozon','7100',('2026-06-01/2026-06-30','2026-07-01/2026-07-31'),('abc',))
    data=evidence(binding[2][-1],0)
    if which=='ads':
        data[which]['campaigns'][0]['control']+=1
    elif which=='returns':
        data[which]['shipping']['total']+=1
    elif which=='price':
        data[which]['fact']['credit']+=1
    else:
        data[which]['batches'][0]['control']+=1
    extra=dict(owner='test',binding=fingerprint(binding),outcomes=data)
    assert set(verified(binding,'test',extra))==set(data)-{which}


@pytest.mark.parametrize('case',['owner','volume','duplicate','period','anchor','sku','campaign'])
def test_no_false_success(case):
    from tasks.native_finance.owner_watch import compare
    a,b=periods('yandex')
    def item(pair,i):
        windows=pair[1].split(',')
        key=('yandex','910703',windows,('demo',))
        payload=dict(owner='A',binding=fingerprint(key),outcomes=evidence(windows[1],i))
        return dict(periods=windows,metrics=verified(key,'A',payload),_anchor=windows)
    base,new=item(a,0),item(b,1)
    area='stock'
    if case=='owner':new['metrics']={}
    if case=='volume':
        area='returns'
        new['metrics'][area]['volume']+=1
    if case=='period':new['periods'][1]='2026-08-02/2026-08-31'
    if case=='duplicate':new['metrics'][area]['lot']=base['metrics'][area]['lot']
    if case=='anchor':new['_anchor']=['other','new']
    if case=='sku':new['metrics'][area]['key']='B'
    if case=='campaign':
        area='price'
        new['metrics'][area]['promo']='Other'
    assert 'issue' in compare(base,new,area,600)
