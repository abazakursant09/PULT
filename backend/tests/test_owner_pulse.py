from test_delivery_watch import rounds,ym_services,ozon_accruals,build_configured_intake_preview
from tasks.native_finance.summary_history import history
from tasks.native_finance.owner_pulse import overview
import pytest


def reports(m):
    if m=='wildberries':
        return rounds(m)[0]
    files=[]
    for i,month in enumerate(['07','08']):
        if m=='ozon':
            files.append(ozon_accruals(month,'31',[
                ('l'+month,'Услуги доставки','Логистика',-80-i*45,42,'P'+month,None),
                ('a'+month,'Продвижение и реклама','Оплата за клик',-25-i*4,42,None,'123')]))
        else:
            files.append(ym_services('2026-'+month,'2026-'+month+'-20',[
                ('Доставка',80+i*20,'70'+month,'test-sku'),('Буст продаж',15+i*3,'70'+month,'test-sku')]))
    return files,'2026-07-01/2026-07-31,2026-08-01/2026-08-31'


@pytest.mark.parametrize('market,expected',[('wildberries',50005),('ozon',4500),('yandex',2000)])
def test_direct(tmp_path,market,expected):
    path=tmp_path/'local.sqlite'
    files,p=reports(market)
    store='910703' if market=='yandex' else '7100'
    key=('seller','key',market,store)
    view=build_configured_intake_preview(market,store,files,p,reviewed_path=None)
    rows=history(path,key,view,files)
    shops=[('key','Demo',market,store)]
    result=overview(path,shops,'seller')[0]
    assert not overview(path,shops,'other')
    assert result['lines'][0]['benchmark']==expected,result
    assert not rows[0].get('metrics')
    assert history(path,key,view,files)==rows
    assert overview(path,shops,'seller')[0]['count']==1
    assert len(result['lines'])==2


def weekly(index):
    from test_native_finance_reviewed_registry import _wb,_replace
    from datetime import date,timedelta
    start=date(2024,2,5)+timedelta(days=index*7)
    last=start+timedelta(days=6)
    books=[_replace(f,('501',str(700+index)),('2024-02-05',str(start)),('2024-02-11',str(last)),
                    ('>40<',f'>{40+index}<'),('1000.20',f'{1000+index*10}.20')) for f in _wb()[:2]]
    return books,f'{start}/{last}'


def test_52_periods(tmp_path):
    path=tmp_path/'history.sqlite'
    key=('seller','key','wildberries','7100')
    def submit(a,b):
        files=a[0]+b[0]
        view=build_configured_intake_preview('wildberries','7100',files,a[1]+','+b[1],reviewed_path=None)
        return history(path,key,view,files)
    weeks=[weekly(i) for i in range(55)]
    for a,b in zip(weeks,weeks[1:]):
        rows=submit(a,b)
    assert len(rows)==8
    assert rows[0]['pulse']['count']==52
    assert rows[0]['pulse']['lines'][0]['times']==52
    assert submit(*weeks[-2:])==rows
    from test_native_finance_reviewed_registry import _replace
    books,period=weeks[-2]
    changed=[_replace(f,('1530.20','1519.99')) for f in books]
    revised=submit((changed,period),weeks[-1])[0]['pulse']
    assert revised['count']==52 and revised['lines'][0]['times']==1


def test_verified_goals(tmp_path):
    from test_owner_watch import periods,stage,verified
    path=tmp_path/'history.sqlite'
    for i,bundle in enumerate(periods('ozon')):
        reg=tmp_path/'reg.json'
        binding,extra=stage('ozon',bundle,i,reg,tmp_path/'s.json')
        view=build_configured_intake_preview('ozon','7100',*bundle,reviewed_path=reg)
        view['reviewedMetrics']=verified(binding,'demo',extra)
        row=history(path,('u','key','ozon','7100'),view,bundle[0])[0]
    assert row['pulse']['suggestions']=={'stock':{'target':1500,'times':1}}

