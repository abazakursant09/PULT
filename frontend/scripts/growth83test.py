import csv,io,time
from decimal import Decimal

def verify83(page,box,upload,shot,login,logout,host):
    from test_mass83 import full83,stocked83
    rail=page.locator('aside.s-rail')
    panel=page.locator('[data-money62]')
    labels=['Цена и спрос','Лимит рекламы','Условия закупки','Цена возврата','Что делать с товаром']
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
    files={m:full83(m) for m in ['ozon','wildberries','yandex']}
    files['ozon']=stocked83()
    def load(m):
        page.goto(host+'/dashboard/stores/'+m+'/import')
        box.wait_for()
        upload(files[m],'')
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
        field.get_by_label('Себестоимость SKU',exact=True).fill('50')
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
    shops.select_option(label='Ozon · Учебный магазин')
    panel.get_by_label('Подробный разбор').select_option(value='89')
    panel.locator('[data-option62]').filter(has_text='100001').first.click(timeout=5000)
    for label,tag in zip(labels,['price','ads','buy','returns','range']):
        panel.get_by_role('button',name=label,exact=True).click(timeout=7000)
        detail=panel.locator('[data-detail62]').inner_text()
        print(tag,detail[:580],flush=True)
        assert '100001' in detail and 'Ozon' in detail
        shot(tag,'[data-money62]')
    shops.select_option(index=0)
    rows=exported()
    counts={k:sum(r[0].split(' · ')[0]==k for r in rows) for k in labels+['Вклад по SKU']}
    print(counts,flush=True)
    assert set(counts.values())=={300}
    for m in files:
        if m=='yandex':
            # Five imports per minute. Respect the same rolling window as the seller.
            while time.monotonic()<next_window:
                page.wait_for_timeout(min(10000, int(1000*(next_window-time.monotonic()))+1))
        load(m)
    logout()
    login()
    home()
    again=exported()
    if sorted(again)!=sorted(rows):
        print('DIFF',len(again),next((r for r in again if r not in rows),[])[:5],flush=True)
    assert sorted(again)==sorted(rows)
    print('PASS 300 SKU reload CSV',flush=True)
