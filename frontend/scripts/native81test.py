import csv,io,os
from decimal import Decimal


def verify81(page,box,upload,shot,login,logout,host):
    from test_wb81 import full81 as wb
    from test_ozon81 import full81 as oz
    from test_ym81 import full81 as ym
    rail=page.locator('aside.s-rail')
    panel=page.locator('[data-money62]')
    for m,make in [('ozon',oz),('wildberries',wb),('yandex',ym),('ozon',oz)]:
        page.goto(host+'/dashboard/stores/'+m+'/import')
        box.wait_for()
        upload(make(),'')
        print('OK',m,flush=True)
    def home():
        rail.locator('a.s-nav[href="/dashboard"]').click()
        panel.wait_for()
        panel.get_by_role('button',name='Изменение начислений',exact=True).click()
    home()
    labels=['Реквизиты товара','Динамика по SKU','Что поменялось','Изменение начислений','Охват ассортимента','Что подтверждено']
    def capture():
        result=[]
        for index,label in enumerate(labels):
            panel.get_by_label('Подробный разбор').select_option(value=str(83+index))
            detail=panel.locator('[data-detail62]')
            detail.wait_for(timeout=6500)
            print(label,detail.inner_text()[:670],flush=True)
            shot(('sku','history','signals','effect','scale','proofs')[index],'[data-money62]')
            if index==3 and detail.locator('summary').count():
                assert 'Сначала сравните число доставок' in detail.inner_text()
                detail.locator('summary').first.click()
                shot('proof','[data-money62]')
                for sku,tag in [('42','ozon'),('test-sku','ym')]:
                    panel.locator('[data-option62]').filter(has_text=sku).first.click()
                    if tag=='ozon':
                        assert 'Возвраты (за' in detail.inner_text() and 'нет суммы' in detail.inner_text()
                    print(tag,detail.inner_text()[:650],flush=True)
                    shot(tag,'[data-money62]')
            while True:
                for card in panel.locator('[data-option62]').all():
                    money=card.locator('.text-right b')
                    value=money.inner_text().replace('−','-').replace('₽','') if money.count() else ''
                    result.append((label,Decimal(''.join(value.split()).replace(',','.')) if value else None))
                more=panel.get_by_role('button',name='Далее',exact=True)
                if not more.count() or more.is_disabled():
                    break
                more.click()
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
    assert all(any(key==label for key,_ in actual) for label in labels)
    assert sorted(v for k,v in actual if k==labels[3])==[-89,-35,-20]
    logout()
    login()
    home()
    assert exported()==actual











