import pytest
from test_returns219 import MARKETS,read,history,overview
from test_wb220 import sample as wb
from test_ozon220 import sample as oz
from test_ym220 import sample as ym
from tasks.native_finance.returns219 import project
from tasks.native_finance.xlsx import ReportError

samples={'wildberries':wb,'ozon':oz,'yandex':ym}


def bundle(m):
    docs=MARKETS[m]()
    store='910703' if m=='yandex' else '7100'
    row=read(m,docs)['returns219'][0]
    return store,docs,row,samples[m](store,row['order'],row['sku'])


def seed220(path,owner):
    shops=[]
    for m in MARKETS:
        store,docs,row,stock=bundle(m)
        files=docs+[stock]
        view=read(m,files)
        history(str(path),(owner,m,m,store),view,files)
        shops.append((m,'Учебный магазин',m,store))
    return shops


@pytest.mark.parametrize('m',MARKETS)
def test_bundle(m):
    store,docs,row,stock=bundle(m)
    for files in (docs+[stock,stock],[stock]+docs):
        view=read(m,files)
        result=project(view['returns219'],[],m,store)['items']
        found=next(r for r in result if r['order']==row['order'])
        assert found['refs'] and found['outstanding'] is None,found
        assert (found['status']=='closed')==(row['qty']==1),found
        assert found['amount']==row['amount']
    with pytest.raises(ReportError):
        read(m,docs+[samples[m]('7111',row['order'],row['sku'])])
    with pytest.raises(ReportError):
        read(m,[stock])
    assert all(x['status']!='closed' for x in project(read(m,docs)['returns219'],[],m,store)['items'])


def test_automatic(tmp_path):
    path=tmp_path/'auto.sqlite'
    shops=seed220(path,'local')
    saved=overview(str(path),shops,'local')
    assert len(saved)==3
    for shop in saved:
        assert any(r['refs'] for r in shop['returns219']['items'])
    assert not overview(str(path),shops,'other')


@pytest.mark.parametrize('fields',[['SKU','Количество товаров','Статус'],['Ozon SKU ID','Количество возвращаемых товаров','Статус возврата']])
def test_ozon_tracking(fields):
    from test_native_finance_sku_fixtures import book
    store,docs,row,_=bundle('ozon')
    raw=book([['ID магазина',store],
              ['Номер отправления','Дата статуса','Дата возврата или отмены',*fields],
              [row['order'],'01.12.2026','30.11.2026',row['sku'],1,'Готов к получению']])
    view=read('ozon',docs+[raw])
    item,=project(view['returns219'],[],'ozon',store)['items']
    assert item['status']=='review' and item['outstanding'] is None
    assert 'готов к получению' in item['refs'][0]

