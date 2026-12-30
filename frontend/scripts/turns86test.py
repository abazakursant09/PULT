import csv,io,time
from decimal import Decimal

def verify86(page,box,upload,shot,login,logout,host):
    from test_mass85 import full85
    page.set_default_timeout(100000)
    rail=page.locator('aside.s-rail')
    panel=page.locator('[data-money62]')
    labels=['Повторный оборот','Календарь на 90 дней','Партии на 90 дней','Стресс оборота','Сравнить правила']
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
        return [r[4:] for r in rows if len(r)>5 and r[4].split(' · ')[0] in labels]
    files={m:full85(m) for m in ['ozon','wildberries','yandex']}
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
    apply('100000')
    def view(i):
        panel.get_by_label('Подробный разбор').select_option(value=str(110+i))
    view(0)
    assert 'Укажите срок' in detail.inner_text()
    timing=panel.locator('[data-timing86]')
    timing.locator('summary').click()
    for market,lead,delay in [('wildberries','3','5'),('ozon','4','7')]:
        inputs=timing.locator(f'[data-shop86="{market}"] input')
        inputs.nth(0).fill(lead)
        inputs.nth(1).fill(delay)
    timing.get_by_role('button',name='Пересчитать оборот').click()
    panel.locator('[data-option62] .text-right b').first.wait_for(timeout=25000)
    expected=detail.inner_text()
    assert '109543,00' in ''.join(expected.split())
    assert '552923,00' in ''.join(expected.split())
    for i,tag in enumerate(['plan','calendar','trades','stress','options']):
        view(i)
        if i==0:
            for btn in panel.locator('[data-option62]').all():
                btn.click()
                print('HORIZON',detail.inner_text()[:650],flush=True)
            panel.locator('[data-option62]').first.click()
        print(tag,detail.inner_text()[:650],flush=True)
        shot(tag,'[data-money62]')
    rows=exported()
    groups=[[r for r in rows if r[0].split(' · ')[0]==k] for k in labels]
    print('COUNTS',list(map(len,groups)),flush=True)
    assert len(groups[0])==len(groups[3])==len(groups[4])==3
    assert len(groups[1])>=3 and groups[2]
    total=sum(Decimal(r[1].replace(',','.')) for r in groups[2])
    print('CSV',total,flush=True)
    assert ('Сповторнымизакупками:'+str(total).replace('.',',')) in ''.join(expected.split())
    logout()
    login()
    home()
    view(0)
    assert detail.inner_text()==expected
    assert sorted(exported())==sorted(rows)
    panel.get_by_label('Подробный разбор').select_option(value='105')
    form.get_by_role('button',name='Сбросить бюджет').click()
    view(0)
    assert 'План оборота не рассчитан' in detail.inner_text()
    print('PASS turnover 1000',flush=True)
