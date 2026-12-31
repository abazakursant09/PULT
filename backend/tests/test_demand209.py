from test_signals201 import read, month, book, history, overview
from test_history203 import inventory, financial
from tasks.native_finance.demand209 import remember, restore
from tasks.native_finance.buy208 import enrich
import sqlite3


def test_sequential(tmp_path):
    path=str(tmp_path/'synthetic.sqlite')
    scope=('owner','demo','ozon','7100')
    shops=[('demo','Demo','ozon','7100')]
    def upload(docs):
        history(path,scope,read('ozon',docs),docs)
        current,=overview(path,shops,'owner')
        return next(r for r in current['signals']['portfolio']['items'] if r['sku']=='42')
    days=[[['Остатки на складах Ozon'],['ID магазина','7100'],['Дата остатков',f'2026-09-{i:02}'],
           ['SKU','Название склада','Артикул','Название товара','Доступный к продаже товар','Резерв'],
           [42,'Склад А','X','Тест',10,3],[42,'Склад Б','X','Тест',0,0]] for i in range(1,31)]
    sep=[month('08','31',-16),month('09','30',-18),book(*days[:15]),book(*days[15:])]
    octo=financial('ozon')+inventory('ozon')
    upload(sep)
    row=upload(octo)
    assert row['check214']['sold']==row['sold']
    assert row['check214']['periods']==0
    assert upload(octo[::-1])['check214']==row['check214']
    assert row['history209']['days']==61 and row['history209']['sold']==4
    assert row['buy208']['limit']==0
    assert upload(octo[::-1])['history209']==row['history209']
    corrected=financial('ozon')+inventory('ozon',10)
    changed=upload(corrected)
    assert 'check214' not in changed
    assert 'history209' not in changed and '2026-10-10' in changed['buy208']['reason']
    assert upload(octo)['buy208']==changed['buy208']
    assert overview(path,shops,'other')==[]


def test_plan():
    db=sqlite3.connect(':memory:')
    for i,qty in enumerate([5,6,10]):
        start=7*i+1
        item=dict(sku='A',sold=qty,days=7,availableDays=7,lead=7)
        report=dict(status='ok',items=[item],start=f'2026-01-{start:02}',end=f'2026-01-{start+6:02}')
        remember(db,'shop',str(i),report)
    restore(db,'shop',report,'2')
    assert item['history209']['buffer']==3 and item['history209']['needed']==33


def test_exact_gap():
    view=read('yandex',financial('yandex')+inventory('yandex'))
    row=view['signals']['portfolio']['items'][0]
    assert '2026-05-01 — 2026-05-29' in row['buy208']['reason']


def test_february_not_march():
    db=sqlite3.connect(':memory:')
    for year,month,days,rate in [(2024,1,31,1),(2024,2,29,2),(2025,1,31,1),
                                 (2025,2,28,2),(2025,12,31,1),(2026,1,31,1)]:
        start=f'{year}-{month:02}'
        item=dict(sku='A',sold=days*rate,days=days,availableDays=days)
        report=dict(status='ok',items=[item],start=start+'-01',end=start+f'-{days}')
        remember(db,'s',start,report)
    restore(db,'s',report,start)
    assert item['history209']['needed']==58

