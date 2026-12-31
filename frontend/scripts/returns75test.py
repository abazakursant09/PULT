import csv,io,os
from decimal import Decimal


def journey75(page,box,upload,shot,login,logout):
    kind=os.environ['SELLER75']
    if kind=='wb':
        from test_wb75 import full75
        market='wildberries'
    elif kind=='ym':
        from test_ym75 import full75
        market='yandex'
    elif kind=='windows':
        from test_windows75 import windows75 as full75
        market='ozon'
    else:
        from test_ozon75 import full75
        market='ozon'
    docs=full75()
    if kind=='ozon':
        from test_windows75 import reasons
        docs.append(reasons())
    rail=page.locator('aside.s-rail')
    panel=page.locator('[data-money62]')
    rail.locator('a.s-nav[href="/dashboard/import"]').click()
    page.locator(f'main.s-main a[href="/dashboard/stores/{market}/import"]').first.click()
    box.wait_for()
    upload(docs,'')
    print('IMPORT',box.inner_text()[:450],flush=True)
    def home():
        rail.locator('a.s-nav[href="/dashboard"]').click()
        panel.wait_for()
        panel.get_by_role('button',name='Причины возвратов',exact=True).click()
    home()
    labels=['Причины возвратов','Что изменить','Эффект по возвратам']
    def capture():
        result=[]
        for index,label in enumerate(labels):
            panel.get_by_label('Подробный разбор').select_option(value=str(50+index))
            detail=panel.locator('[data-detail62]')
            detail.wait_for(timeout=6500)
            print(label,detail.inner_text()[:670],flush=True)
            shot(('why','action','effect')[index],'[data-money62]')
            if not index and detail.locator('summary').count():
                detail.locator('summary').first.click()
                shot('proof','[data-money62]')
            for card in panel.locator('[data-option62]').all():
                money=card.locator('.text-right b')
                value=money.inner_text().replace('−','-').replace('₽','') if money.count() else ''
                result.append((label,Decimal(''.join(value.split()).replace(',','.')) if value else None))
        return result
    def exported():
        board=page.locator('[data-board250]')
        board.locator('summary').first.click()
        with page.expect_download() as event:
            board.get_by_text('Выгрузить решения в CSV',exact=True).click()
        rows=csv.reader(io.StringIO(event.value.path().read_text(encoding='utf-8-sig')),delimiter=';')
        return [(r[4].split(' · ')[0],Decimal(r[5].replace(',','.')) if r[5] else None)
                for r in rows if len(r)>5 and r[4].split(' · ')[0] in labels]
    expected=capture()
    actual=exported()
    print('CSV',actual,flush=True)
    assert expected==actual,(expected,actual)
    if kind=='windows':
        assert (labels[2],Decimal('-24')) in actual
    else:
        assert (labels[0],Decimal(23 if kind=='ym' else 35)) in actual
    logout()
    login()
    home()
    assert exported()==actual

