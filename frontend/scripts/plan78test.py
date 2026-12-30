import csv,io,os
from decimal import Decimal


def verify78(page,box,upload,shot,login,logout):
    from test_plan78 import ready78
    kind=os.environ['SELLER78']
    market,_,_,docs=ready78(kind)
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
        panel.get_by_role('button',name='Календарь закупок',exact=True).click()
    home()
    labels=['Потребность в товаре','Когда заказать','Распределение денег','Лишний запас','Запасной поставщик','Календарь закупок']
    def capture():
        result=[]
        for index,label in enumerate(labels):
            panel.get_by_label('Подробный разбор').select_option(value=str(65+index))
            detail=panel.locator('[data-detail62]')
            detail.wait_for(timeout=6500)
            print(label,detail.inner_text()[:670],flush=True)
            shot(('demand','date','fund','guard','backup','calendar')[index],'[data-money62]')
            if index in (4,5):
                panel.locator('[data-option62]').nth(1).click()
                print('SECOND',detail.inner_text()[:500],flush=True)
                shot('reserve' if index==4 else 'arrival','[data-money62]')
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
    expected_profit={'ozon':'1291.20','ym':'1293.76','wb':'1288.00'}[kind]
    assert (labels[2],Decimal(expected_profit)) in actual,actual
    assert sum(v for k,v in actual if k==labels[5])==Decimal({'wb':'4432','ym':'4426.24','ozon':'4428.80'}[kind])
    assert any(key==labels[-1] and amount is not None for key,amount in actual)
    logout()
    login()
    home()
    assert exported()==actual







