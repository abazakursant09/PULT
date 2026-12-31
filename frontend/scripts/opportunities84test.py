
import csv,io,time
from decimal import Decimal

def verify84(page,box,upload,shot,login,logout,host):
    from test_mass84 import full84
    page.set_default_timeout(150000)
    rail=page.locator('aside.s-rail')
    panel=page.locator('[data-money62]')
    labels=['Где заработать больше','Динамика спроса','Сравнить цены','Прирост от рекламы','Сколько закупить']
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
    files={m:full84(m) for m in ['ozon','wildberries','yandex']}
    def load(m):
        page.goto(host+'/dashboard/stores/'+m+'/import')
        box.wait_for()
        started=time.monotonic()
        upload(files[m],'')
        print('loaded',m,round(time.monotonic()-started,1),flush=True)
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
    shops.select_option(index=0)
    panel.get_by_label('Подробный разбор').select_option(value='100')
    detail=panel.locator('[data-detail62]')
    print('TOP',detail.inner_text()[:800],flush=True)
    shot('top','[data-money62]')
    first=detail.locator('.s61hint').first.inner_text().split(' · ')[:3]
    assert 'Сценарий' in detail.inner_text()
    assert '100144' in first and 'Ozon' in first
    for label,tag in zip(labels[1:],['demand','price','ads','buy']):
        panel.get_by_role('button',name=label,exact=True).click(timeout=9000)
        print(tag,detail.inner_text()[:680],flush=True)
        assert first==detail.locator('.s61hint').first.inner_text().split(' · ')[:3]
        shot(tag,'[data-money62]')
    rows=exported()
    counts={k:sum(r[0].split(' · ')[0]==k for r in rows) for k in labels+['Вклад по SKU']}
    print(counts,flush=True)
    assert set(counts.values())=={500}
    money=[Decimal(r[1].replace(',','.')) for r in rows if r[0].split(' · ')[0]==labels[0] and r[1]]
    print('Ranked',len(money),money[:5],flush=True)
    assert money and min(money)>0 and money==sorted(money,reverse=True)
    assert money[:3]==[1820,1680,1610] and len(money)==200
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
    print('PASS 500 SKU reload CSV',flush=True)
