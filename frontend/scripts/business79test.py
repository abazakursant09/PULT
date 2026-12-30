import csv,io,os
from decimal import Decimal


def verify79(page,box,upload,shot,login,logout,host):
    from test_business79 import case79
    rail=page.locator('aside.s-rail')
    panel=page.locator('[data-money62]')
    for m in ['ozon','wildberries','yandex']:
        page.goto(host+'/dashboard/stores/'+m+'/import')
        box.wait_for()
        upload(case79(m),'')
        print('OK',m,flush=True)
        if m=='wildberries':
            rail.locator('a.s-nav[href="/dashboard"]').click()
            panel.get_by_role('button',name='Бюджет собственника',exact=True).click()
            panel.get_by_text('Общий план не рассчитан',exact=True).first.wait_for(timeout=6000)
            shot('hold','[data-money62]')
    def home():
        rail.locator('a.s-nav[href="/dashboard"]').click()
        panel.wait_for()
        panel.get_by_role('button',name='Бюджет собственника',exact=True).click()
    home()
    labels=['Спрос без акций','Общий склад','Бюджет собственника','Деньги по датам','Медленные товары','Точность плана']
    def capture():
        result=[]
        for index,label in enumerate(labels):
            panel.get_by_label('Подробный разбор').select_option(value=str(71+index))
            detail=panel.locator('[data-detail62]')
            detail.wait_for(timeout=6500)
            print(label,detail.inner_text()[:670],flush=True)
            shot(('demand','pool','budget','cash','slow','learn')[index],'[data-money62]')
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
    assert (labels[2],Decimal('930')) in actual
    assert (labels[0],Decimal('1500')) in actual
    logout()
    login()
    home()
    assert exported()==actual









