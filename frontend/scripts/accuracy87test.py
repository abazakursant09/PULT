import csv,io,time
from decimal import Decimal

def verify87(page,box,upload,shot,login,logout,host):
    from test_mass87 import full87 as full85
    page.set_default_timeout(100000)
    rail=page.locator('aside.s-rail')
    panel=page.locator('[data-money62]')
    labels=['Прогноз на месяц','Состав затрат SKU','Точность прогноза','Отклонения SKU']
    def home():
        rail.locator('a.s-nav[href="/dashboard"]').click()
        panel.wait_for()
        board=panel.locator('[data-owner208]')
        board.wait_for(timeout=15000)
        print('HOME208',board.inner_text()[:950],flush=True)
        shot('start208','[data-money62]')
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
    def overview(label):
        shops.select_option(index=0)
        panel.locator('[data-view62="0"]').click()
        board=panel.locator('[data-owner208]')
        assert board.locator('.s61grid').count()==3
        for money in board.locator('button.s61item strong').all():
            assert money.bounding_box()['height']<44
        print(label,board.inner_text()[:1400],flush=True)
        shot(label,'[data-money62]')
        board.get_by_text('Разобрать →',exact=True).first.click()
        detail.wait_for()
        assert 'Ozon' in detail.inner_text()
        if label=='recheck208':
            if '163,42' not in detail.inner_text():
                assert panel.locator('[data-profit239]').count()==1
                panel.get_by_label('Подробный разбор').select_option(value='139')
            assert 'После решения' in detail.inner_text() and '163,42' in detail.inner_text()
        shot(label+'-detail','[data-money62]')
    overview('home208')
    plan_names=['Цена и акция','Реклама по SKU','План пополнения','Доставка и возвраты','Деньги и резервы','Роль товара']
    more=['Стратегия цены','Рекламные вложения','Очередность закупок','Проверка удержаний','План капитала','Решения собственника']
    if panel.locator('option[value="130"]').count():
        plan_names+=more
    def plans():
        shops.select_option(label='Ozon · Учебный магазин')
        for idx,label in enumerate(plan_names,119):
            panel.get_by_label('Подробный разбор').select_option(value=str(idx))
            assert label in panel.locator('h2').first.inner_text()
            text=detail.inner_text(timeout=6000)
            assert text and not any(x in text for x in ['NaN','undefined','Infinity'])
            print('PLAN',idx,text[:410],flush=True)
            shot('plan'+str(idx),'[data-money62]')
        for shop in ['WB','Яндекс']:
            tag=next((x for x in shops.locator('option').all_text_contents() if shop in x),None)
            if tag:
                shops.select_option(label=tag)
                panel.get_by_label('Подробный разбор').select_option(value='119')
                print('PLAN',shop,detail.inner_text()[:260],flush=True)
                shot('plan'+('wb' if shop=='WB' else 'ym'),'[data-money62]')
    if panel.locator('option[value="119"]').count():
        plans()
        shops.select_option(label='Ozon · Учебный магазин')
        panel.get_by_label('Подробный разбор').select_option(value='119')
        mark=detail.get_by_role('button',name='Отметить действие выполненным')
        mark.click(timeout=7000)
        assert 'Действие отмечено' in detail.inner_text()
        mark.click()
        assert 'уже отмечено' in detail.inner_text()
        labels.extend(plan_names)
        labels.extend(['Итоги по товарам','Что проверить первым','История действий','Сверка затрат','Комплект магазина',
                       'Ближайшее действие','Что найдено в XLSX','Проверка экономии','Результат действия','Надёжность прогноза','Следующий отчёт'])
    def view(i):
        panel.get_by_label('Подробный разбор').select_option(value=str(115+i))
    def oz():
        shops.select_option(label='Ozon · Учебный магазин')
    oz()
    view(0)
    print('FORECAST',detail.inner_text()[:660],flush=True)
    shot('forecast','[data-money62]')
    pin=panel.get_by_role('button',name='Зафиксировать прогноз магазина')
    pin.click()
    assert '400' in detail.locator('[role=status]').first.inner_text()
    pin.click()
    assert 'Перезапись' in detail.inner_text()
    conditions=panel.locator('[data-forecast87] details')
    conditions.locator('summary').click()
    for inp,value in zip(conditions.locator('input').all(),['5','5','2','3','4','2026-09-30']):
        inp.fill(value)
    button=conditions.get_by_role('button',name='Проверить условия')
    button.click()
    print('MISSING',conditions.inner_text()[-550:],flush=True)
    assert 'Закупка отложена' in conditions.inner_text()
    conditions.get_by_role('checkbox').check()
    button.click()
    print('ORDER',conditions.inner_text()[-650:],flush=True)
    shot('order','[data-money62]')
    view(1)
    shot('quality','[data-money62]')
    view(2)
    assert 'недоступна' in detail.inner_text()
    files['ozon']=full85('ozon',True)
    load('ozon')
    home()
    oz()
    field=panel.locator('[data-input82]')
    field.locator('summary').click()
    field.get_by_label('Себестоимость SKU').fill('50')
    field.get_by_label('Расходы вне XLSX').fill('1')
    field.get_by_role('checkbox').check()
    field.get_by_role('button',name='Заменить расходы для всех').click()
    view(2)
    expected=detail.inner_text()
    print('SCORE',expected,flush=True)
    assert 'Объём:' in expected and 'Цена:' in expected
    shot('score','[data-money62]')
    assert '400 из 400' in expected and '739320,00' in ''.join(expected.split())
    view(3)
    print('DIFF',detail.inner_text()[:470],flush=True)
    shot('errors','[data-money62]')
    view(0)
    assert 'Сверено месяцев: 1' in detail.inner_text()
    shot('learn88','[data-money62]')
    if len(labels)>4:
        panel.get_by_label('Подробный разбор').select_option(value='130')
        print('FOLLOW148',detail.inner_text()[:650],flush=True)
        assert 'После решения' in detail.inner_text()
        shot('follow148','[data-money62]')
        overview('recheck208')
        oz()
        for idx in [133,134,137,139,140,141]:
            panel.get_by_label('Подробный разбор').select_option(value=str(idx))
            detail.wait_for(timeout=5000)
            print('OWNER',idx,detail.inner_text()[:250],flush=True)
            shot('owner'+str(idx),'[data-money62]')
    view(3)
    rows=exported()
    if len(labels)>4:
        print('CSV148',sorted(set(r[0].split(' · ')[0] for r in rows)),flush=True)
        assert all(any(r[0].split(' · ')[0]==label for r in rows) for label in plan_names)
        assert all(any(r[0].split(' · ')[0]==label for r in rows) for label in labels[-11:])
    diffs=[Decimal(r[1].replace(',','.')) for r in rows if r[0].split(' · ')[0]==labels[3] and r[1]]
    print('DIFFS',len(diffs),sum(diffs),sum(abs(x) for x in diffs),flush=True)
    assert len(diffs)==400 and str(abs(sum(diffs))).replace('.',',') in ''.join(expected.split())
    logout()
    login()
    home()
    oz()
    view(2)
    assert detail.inner_text()==expected
    assert sorted(exported())==sorted(rows)
    panel.get_by_label('Подробный разбор').select_option(value='143')
    form=panel.locator('[data-profit239]')
    form.wait_for(timeout=10000)
    for field,amount in zip(form.locator('input').all(),['10000','20000','3000']):
        field.fill(amount)
    form.get_by_role('button',name='Пересчитать прибыль').click()
    form.get_by_text('Сохранено для этого магазина и периода.').wait_for(timeout=20000)
    page.wait_for_timeout(550)
    print('OWNER239',detail.inner_text()[:500],flush=True)
    assert '706320,00' in ''.join(detail.inner_text().split())
    shot('net268','[data-money62]')
    for idx in (142,144,146,147,148,149):
        panel.get_by_label('Подробный разбор').select_option(value=str(idx))
        print('PILOT',idx,detail.inner_text(timeout=4500)[:220],flush=True)
        shot('pilot'+str(idx),'[data-money62]')
    shops.select_option(index=0)
    panel.locator('[data-view62="0"]').click()
    shot('owner268','[data-money62]')
    from pathlib import Path
    folder=Path(__file__).resolve().parents[2]/'output'/'pdf'
    folder.mkdir(parents=True,exist_ok=True)
    assert page.locator('#report268 .sheet268').count()==3
    page.evaluate("document.body.classList.add('printing268')")
    page.pdf(path=folder/'pult-509-568.pdf',prefer_css_page_size=True,print_background=True)
    page.evaluate("document.body.classList.remove('printing268')")
    print('PASS accuracy 87',flush=True)
