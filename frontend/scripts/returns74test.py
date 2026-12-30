import csv, io, os
from decimal import Decimal
from test_history203 import financial
from books65 import books65


def test74(page,box,upload,shot):
    kind=os.environ['SELLER74']
    if kind=='wb':
        from test_wb74 import full74
        market='wildberries'
    elif kind=='ym':
        from test_ym74 import full74
        market='yandex'
    else:
        from test_ozon74 import full74
        market='ozon'
    docs=books65('ozon')[0] if market=='ozon' else financial(market)
    extra=full74()
    rail=page.locator('aside.s-rail')
    panel=page.locator('[data-money62]')
    rail.locator('a.s-nav[href="/dashboard/import"]').click()
    page.locator(f'main.s-main a[href="/dashboard/stores/{market}/import"]').first.click()
    box.wait_for()
    upload(docs+extra+[extra[0]],'')
    print('IMPORT',box.inner_text()[:620],flush=True)
    rail.locator('a.s-nav[href="/dashboard"]').click()
    panel.wait_for()
    panel.get_by_role('button',name='Возвраты и прибыль',exact=True).click()
    print('RETURN',panel.inner_text()[-1050:],flush=True)
    shot('return','[data-money62]')
    panel.locator('[data-detail62]').get_by_text('Строки XLSX',exact=True).click(timeout=6000)
    shot('sources','[data-money62]')
    board=page.locator('[data-board250]')
    board.locator('summary').first.click()
    with page.expect_download() as event:
        board.get_by_text('Выгрузить решения в CSV',exact=True).click()
    rows=csv.reader(io.StringIO(event.value.path().read_text(encoding='utf-8-sig')),delimiter=';')
    actual={r[2]:Decimal(r[5].replace(',','.')) for r in rows if len(r)>5 and r[4].startswith('Возвраты и прибыль ·')}
    print('CSV',actual,flush=True)
    assert actual=={'wb':{'321':Decimal('1000')},'ym':{'test-sku':Decimal('60')},'ozon':{'42':Decimal('215')}}[kind]
    for k,v in actual.items():
        assert format(v,'.2f').replace('.',',') in panel.inner_text().replace('\xa0','').replace('\u202f','').replace('−','-').replace(' ','')

