import csv,io,os
from decimal import Decimal


def verify77(page,box,upload,shot,login,logout):
    from test_supply77 import inputs77
    kind=os.environ['SELLER77']
    market,_,_,docs,pair,plan=inputs77(kind)
    docs.extend([*pair,plan])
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
        panel.get_by_role('button',name='Документы поставки',exact=True).click()
    home()
    labels=['Документы поставки','Рейтинг поставщиков','Цена годной единицы','Сравнение поставщиков','Условия переговоров','Следующая закупка']
    def capture():
        result=[]
        for index,label in enumerate(labels):
            panel.get_by_label('Подробный разбор').select_option(value=str(59+index))
            detail=panel.locator('[data-detail62]')
            detail.wait_for(timeout=6500)
            print(label,detail.inner_text()[:670],flush=True)
            shot(('docs','rank','cost','compare','terms','order')[index],'[data-money62]')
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
    if kind=='ozon':
        assert (labels[2],Decimal('118')) in actual and (labels[2],Decimal('108.40')) in actual
    logout()
    login()
    home()
    assert exported()==actual





