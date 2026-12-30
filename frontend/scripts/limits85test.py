import csv,io,time
from decimal import Decimal

def verify85(page,box,upload,shot,login,logout,host):
    from test_mass85 import full85
    page.set_default_timeout(100000)
    page.on('requestfailed',lambda r:print('FAIL',r.method,r.failure,flush=True))
    page.on('pageerror',lambda err:print('PAGEERROR',str(err)[:350],flush=True))
    rail=page.locator('aside.s-rail')
    panel=page.locator('[data-money62]')
    labels=['Общий лимит закупок','Состав закупки','Отложено и почему','Вклад на рубль','Срок продажи партии']
    def home():
        rail.locator('a.s-nav[href="/dashboard"]').click()
        panel.wait_for()
        panel.get_by_role('button',name='Вклад по SKU',exact=True).click(timeout=15000)
    def exported():
        board=page.locator('[data-board250]')
        board.locator('summary').first.click()
        with page.expect_download() as event:
            board.get_by_text('Выгрузить решения в CSV',exact=True).click(timeout=15000)
        rows=csv.reader(io.StringIO(event.value.path().read_text(encoding='utf-8-sig')),delimiter=';')
        return [r[4:] for r in rows if len(r)>5 and r[4].split(' · ')[0] in labels+['Вклад по SKU']]
    files={m:full85(m) for m in ['ozon','wildberries','yandex']}
    def load(m):
        page.goto(host+'/dashboard/stores/'+m+'/import')
        box.wait_for()
        try:
            upload(files[m],'')
        except Exception:
            print('SCREEN',box.inner_text()[:850],flush=True)
            raise
        print('loaded',m,flush=True)
    for m in files:
        load(m)
        if m=='ozon':
            next_window=time.monotonic()+61
    home()
    shops=panel.get_by_label('Магазин для сравнения')
    print(shops.inner_text(),flush=True)
    for i in range(1,4):
        shops.select_option(index=i)
        panel.get_by_label('Подробный разбор').select_option(value='89')
        field=panel.locator('[data-input82]')
        field.wait_for(timeout=8000)
        if field.get_attribute('open') is None:
            field.locator('summary').click()
        field.get_by_label('Себестоимость SKU',exact=True).fill('350' if 'WB' in shops.locator('option:checked').inner_text() else '50')
        field.get_by_label('Расходы вне XLSX',exact=True).fill('1')
        field.get_by_label('Период цены').select_option(value='')
        field.get_by_role('checkbox').check()
        field.get_by_role('button',name='Заменить расходы для всех').click()
        if field.get_attribute('open') is not None:
            field.locator('summary').click()
        print(panel.locator('[data-detail62]').inner_text()[:350],flush=True)
        panel.get_by_label('Подробный разбор').select_option(value='94')
        print(panel.locator('[data-detail62]').inner_text()[:400],flush=True)
        shot('shop'+str(i),'[data-money62]')
    shops.select_option(index=0)
    panel.get_by_label('Подробный разбор').select_option(value='105')
    detail=panel.locator('[data-detail62]')
    form=panel.locator('[data-limit85]')
    def apply(cash):
        for field,v in zip(form.locator('input').all(),[cash,'12000','5000','3000']):
            field.fill(v)
        form.get_by_role('button',name='Распределить',exact=True).click()
        page.wait_for_timeout(550)
        print('SUMMARY',detail.inner_text()[:850],flush=True)
    apply('19000')
    assert 'Не хватает' in detail.inner_text()
    shot('shortage','[data-money62]')
    apply('100000')
    expected=detail.inner_text()
    assert 'Закупить' in expected
    compact=''.join(expected.split())
    assert all(s in compact for s in ('Ozon:48150,00','WB:31850,00','Защищено:20000,00','1054шт.'))
    shot('plan','[data-money62]')
    for i,tag in [(1,'orders'),(3,'roi'),(4,'speed'),(2,'defer')]:
        panel.get_by_role('button',name=labels[i],exact=True).click()
        print(tag,detail.inner_text()[:460],flush=True)
        shot(tag,'[data-money62]')
    rows=exported()
    counts=[sum(r[0].split(' · ')[0]==k for r in rows) for k in labels+['Вклад по SKU']]
    print('COUNTS',counts,flush=True)
    assert counts[0]==1 and counts[1]+counts[2]==1000 and counts[3:]==[1000]*3
    amounts=[Decimal(r[1].replace(',','.')) for r in rows if r[0].split(' · ')[0]==labels[1] and r[1]]
    total=sum(amounts)
    assert total==109543 and counts[1]==74
    print('CSV',len(amounts),total,flush=True)
    assert len(amounts)==counts[1] and str(total).replace('.',',') in ''.join(expected.split())
    logout()
    login()
    home()
    panel.get_by_label('Подробный разбор').select_option(value='105')
    assert detail.inner_text()==expected
    assert sorted(exported())==sorted(rows)
    form.get_by_role('button',name='Сбросить бюджет').click()
    assert 'Задайте' in detail.inner_text()
    print('PASS 1000 SKU reload CSV',flush=True)
