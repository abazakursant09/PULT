from test_native_finance_reviewed_registry import _wb,_replace
from test_native_finance_sku_charges import ozon_accruals,ym_services
from tasks.native_finance.native_intake import build_configured_intake_preview
from tasks.native_finance.summary_history import history
from tasks.native_finance.delivery_watch import Change
import pytest


def rounds(m):
    if m=='wildberries':
        pair=_wb()
        third=[_replace(f,('502','503'),('2024-02-12','2024-02-19'),('2024-02-18','2024-02-25'),('>75<','>63<')) for f in pair[2:]]
        dates=['2024-02-05/2024-02-11','2024-02-12/2024-02-18','2024-02-19/2024-02-25']
        books=[pair[:2],pair[2:],third]
    else:
        dates=[f'2026-{n}-01/2026-{n}-{end}' for n,end in [('06',30),('07',31),('08',31)]]
        if m=='ozon':
            dates=['2026-05-01/2026-05-31','2026-06-01/2026-06-30','2026-07-01/2026-07-31']
        books=[]
        for i,fee in enumerate([80,100,88]):
            n='0'+str(i+6)
            if m=='ozon':
                b=ozon_accruals('0'+str(i+5),'30' if i==1 else '31',[(str(i+1),'Услуги доставки','Логистика',-fee,42,'P'+n,None)])
            else:
                b=ym_services('2026-'+n,'2026-'+n+'-20',[('Доставка',fee,'70'+n,'test-sku')])
            books.append([b])
    return [(books[i]+books[i+1],','.join(dates[i:i+2])) for i in [0,1]]


@pytest.mark.parametrize('market',['wildberries','ozon','yandex'])
def test_decision(tmp_path,market):
    db=tmp_path/'new.sqlite'
    shop='910703' if market=='yandex' else '7100'
    ident=('seller','key',market,shop)
    examples=rounds(market)
    def run(i):
        files,p=examples[i]
        view=build_configured_intake_preview(market,shop,files,p,reviewed_path=None)
        return history(db,ident,view,files)
    base=run(0)[0]
    assert base['eligible'],base
    change=Change(revision=base['revision'],kind='route',target=1000,cost=200,sku='',observation='')
    with pytest.raises(ValueError): history(db,('other',*ident[1:]),change=change)
    with pytest.raises(ValueError): history(db,ident,change=change.model_copy(update={'sku':'unknown'}))
    plan=history(db,ident,change=change)[0]
    assert plan['hold'] and 'result' not in plan
    with pytest.raises(ValueError): history(db,ident,change=change)
    new,old=run(1)
    assert old.get('result',{}).get('gross')==1200,old
    assert 'net' not in old['result']
    confirm=Change(revision=base['revision'],kind='confirm',target=0,cost=200,sku='',observation=new['revision'])
    with pytest.raises(ValueError): history(db,ident,change=confirm.model_copy(update={'observation':'0'*64}))
    result=history(db,ident,change=confirm)[1]['result']
    assert result['net']==1000 and result['gap']==0
    assert history(db,ident)[1]['result']==result
    with pytest.raises(ValueError):history(db,ident,change=confirm)


@pytest.mark.parametrize('case',['sku','changed','different','unknown','replaced','shorter','cancel','over'])
def test_safety(case,tmp_path):
    db=tmp_path/'history.sqlite'
    ident=('seller','key','wildberries','7100')
    examples=rounds('wildberries')
    def submit(i):
        files,p=examples[i]
        view=build_configured_intake_preview('wildberries','7100',files,p,reviewed_path=None)
        if case in ('sku','different','unknown'):
            # Unit test at the verified projection boundary, not a workbook claim.
            view['skuLogistics']=dict(period=p.split(',')[1],unmatched=int(case=='unknown' and i==1),
                rows=[dict(status='reduced',sku='321',drag=('20,30 ₽','14,05 ₽')[i],
                           operations=dict(forward=1+int(case=='different' and i==1),reverse=0),refs=['line 2'])])
        return history(db,ident,view,files)
    a=submit(0)[0]
    c=Change(revision=a['revision'],kind='pack',cost=100,target=500 if case!='over' else 9000,
             sku='321' if case in ('sku','different','unknown') else '',observation='')
    if case=='over':
        with pytest.raises(ValueError):history(db,ident,change=c)
        return
    history(db,ident,change=c)
    if case=='cancel':
        assert 'decision' not in history(db,ident,change=c.model_copy(update={'kind':'cancel'}))[0]
        return
    if case in ('changed','replaced'):
        index=int(case=='changed')
        files=examples[index][0]
        files[0]=_replace(files[0],('>1200<','>1201<'))
        old=submit(index)[1]
    elif case=='shorter':
        files,p=examples[1]
        examples[1]=([_replace(f,('2024-02-25','2024-02-24')) for f in files],p.replace('2024-02-25','2024-02-24'))
        old=submit(1)[1]
    else:
        old=submit(1)[1]
    if case=='sku':
        assert old['result']['gross']==625
    else:
        assert old['hold'] and 'result' not in old

