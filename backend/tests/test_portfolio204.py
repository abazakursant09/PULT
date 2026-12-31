import json
from test_history203 import inventory, financial, read, book
from test_signals201 import history, overview
from tasks.native_finance.account_profile import profile, Update


def october():
    rows = [["Период: с 01.10.2026 по 31.10.2026"],["ID магазина","7100"],
            ["ID начисления","Дата начисления","Группа услуг","Тип начисления",
             "Сумма итого, руб.","SKU","Группа товаров","Количество"]]
    for i,day in enumerate([5,12,19,26]):
        for group,kind,amount in [("Продажи","Сумма реализации",100),("Услуги доставки","Логистика",-20)]:
            rows.append([str(500+len(rows)),f"2026-10-{day:02}",group,kind,amount,42,"Книги",1])
    return book(rows)


def test_periods():
    docs = financial('ozon')
    view=read('ozon',docs+inventory('ozon'))
    p=view['signals']['portfolio']
    a,b=p['items']
    assert a['xyz'] is None and b['xyz'] is None
    assert a['extra']==10 and a['value'] is None and b['extra'] is None
    assert a['revenue']==22000 and b['revenue']==24000
    assert read('ozon',docs[::-1]+[docs[0]]+inventory('ozon'))['signals']['portfolio']['lines']==p['lines']
    case=read('ozon',[docs[0],october()])
    item=next(i for i in case['signals']['portfolio']['items'] if i['sku']=='42')
    assert item['weekly']==[1]*4 and item['xyz']=='X'


def test_price_scope(tmp_path):
    path=str(tmp_path/'portfolio.sqlite')
    scope=('owner','store','ozon','7100')
    shops=[('store','Demo','ozon','7100')]
    docs=financial('ozon')+inventory('ozon')
    history(path,scope,read('ozon',docs),docs)
    def current():
        return overview(path,shops,'owner')[0]['signals']['portfolio']['items'][0]
    assert current()['cost'] is None
    ident=json.dumps(['42','ед. отчёта'],ensure_ascii=False,separators=(',',':'))
    revision=overview(path,shops,'owner')[0]['revision']
    profile(path,scope,Update(version=0,revision=revision,terms={},expenses={},prices=[
        dict(id=ident,period='2026-10-01/2026-10-31',price='90,01')]))
    assert current()['value']==90010
    assert overview(path,shops,'other')==[]
    changed=financial('ozon')+inventory('ozon',10)
    history(path,scope,read('ozon',changed),changed)
    assert current()['value'] is None
    import pytest
    with pytest.raises(ValueError):
        profile(path,scope,Update(version=1,revision=revision,terms={},expenses={},prices=[]))


def test_no_free_balance_or_no_sales():
    for market in ('wildberries','yandex'):
        result=read(market,financial(market)+inventory(market))['signals']['portfolio']
        assert result['items'][0]['extra'] is None
        assert result['items'][0]['value'] is None
