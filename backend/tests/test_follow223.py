from test_prevent222 import (sqlite3,closing,sha256,json,read,register,proof,history,overview,MARKETS)
from test_native_finance_sku_fixtures import book
from test_ozon221 import SHOP,HEAD,ROW


def seed223(path,owner,previous=True,expense=500):
    shops=[]
    for m,sample in MARKETS.items():
        store='910703' if m=='yandex' else '7100'
        identity=(owner,m,m,store)
        shops.append((m,'Учебный магазин',m,store))
        if m!='wildberries':
            docs=sample()
            if m=='ozon':
                docs.append(book([SHOP,HEAD+['Тип возврата','Причина возврата'],
                                  ROW+['Клиентский возврат','Не подошёл размер']]))
            history(str(path),identity,read(m,docs),docs)
            continue
        key=sha256(json.dumps(identity).encode()).hexdigest()
        records=[]
        for old in ([True,False] if previous else [False]):
            windows=[('490','2024-01-22','2024-01-28'),('491','2024-01-29','2024-02-04')] if old else None
            docs=sample(sold=30,cause='Дефект шва',windows=windows,returned=(3,3 if old else 1))
            view=read(m,docs)
            history(str(path),identity,view,docs)
            rows=view['returns219']
            for i,row in enumerate(rows):
                p=proof(row,key,m,store)
                p.update(events=[dict(id=row['order'],kind='restock',amount=row['qty'],ref='Акт '+row['order'])],
                         logisticsRef='Доставка '+row['order'],
                         logistics=dict(forward=0,reverse=1000*row['qty'],other=0,credit=0),
                         facts223=dict(batch='Т-01',defect='Дефект шва',complaint='Дефект шва',ref='Осмотр '+row['order']))
                if not i:
                    p['basis222']=dict(comparable=True,addresses=[x['address'] for x in rows],sold=60,
                        source='Учебная сверка продаж и затрат',excludesReturns=True,before=10000 if old else 11000)
                    if not old:
                        p['basis222'].update(baseSold=60,baseReturned=6,expense=expense,
                            measureRef='Синтетика · проверка швов · 5–18 февраля',
                            variants=[dict(variant='M',sold=30,returned=3),dict(variant='L',sold=30,returned=1)])
                records.append(p)
        with closing(sqlite3.connect(path)) as db,db:
            register(db,key,records)
    return shops


def test_follow(tmp_path):
    for old,expense in [(True,500),(False,500),(True,None),(True,2500)]:
        path=tmp_path/f'follow{old}{expense}.sqlite'
        shops=seed223(path,'demo',old,expense)
        risks={s['market']:s['returns219']['prevention'][0] for s in overview(str(path),shops,'demo')}
        w=risks['wildberries']
        f=w['follow']
        assert f['sold']==60 and len(f['hints'])==3,f
        assert w['bps']==667 and w['after']==7000,w
        if old and expense is not None:
            assert f['net']==2000-expense and f['delta']==3000-expense and f['cap']==1999,f
        else:
            assert 'net' not in f
        assert risks['ozon']['bps']==3333 and risks['yandex']['bps'] is None
        assert not overview(str(path),shops,'other')

