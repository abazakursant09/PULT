import csv,io,os
from decimal import Decimal


def verify80(page,box,upload,shot,login,logout,host):
    from test_business80 import docs80
    rail=page.locator('aside.s-rail')
    panel=page.locator('[data-money62]')
    def load(m,stage):
        if stage==1 and m=='yandex':
            # Five submissions per minute. Keep the same browser and account.
            for _ in range(2):
                page.wait_for_timeout(31000)
        page.goto(host+'/dashboard/stores/'+m+'/import')
        box.wait_for()
        upload(docs80(m,stage),'')
        print('OK',m,stage,flush=True)
    def home():
        rail.locator('a.s-nav[href="/dashboard"]').click()
        panel.wait_for()
        panel.get_by_role('button',name='План действий и денег',exact=True).click()
    for stage in (0,1,2):
        for m in ['ozon','wildberries','yandex']:
            load(m,stage)
        if stage==1:
            home()
            panel.get_by_label('Подробный разбор').select_option(value='82')
            print('BEFORE',panel.inner_text()[:700],flush=True)
            assert 'Общий итог не подтверждён' in panel.inner_text()
            shot('wait','[data-money62]')
    load('ozon',2)
    home()
    labels=['Связь артикулов','История товара','Сезонность','Маршрут товара','План действий и денег','Проверка исполнения']
    def capture():
        result=[]
        for index,label in enumerate(labels):
            panel.get_by_label('Подробный разбор').select_option(value=str(77+index))
            detail=panel.locator('[data-detail62]')
            detail.wait_for(timeout=6500)
            print(label,detail.inner_text()[:670],flush=True)
            shot(('match','history','season','move','mix','actual')[index],'[data-money62]')
            if not index and detail.locator('summary').count():
                detail.locator('summary').first.click()
                shot('proof','[data-money62]')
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
    assert (labels[4],Decimal('625')) in actual
    assert (labels[5],Decimal('-75')) in actual
    logout()
    login()
    home()
    assert exported()==actual











