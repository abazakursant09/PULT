def check60(page, review, shot, csv, io):
    def export():
        with page.expect_download() as dl:
            review.get_by_text('Выгрузить решения в CSV', exact=True).click()
        data = dl.value.path().read_text(encoding='utf-8-sig')
        return list(csv.reader(io.StringIO(data), delimiter=';'))[1:]
    before = export()
    assert all(len(r)==8 for r in before)
    assert not any(r[4].startswith(('Порог цены ·','Предел рекламы ·')) and r[5] for r in before)
    review.get_by_role('button',name='Разбор',exact=True).click()
    review.get_by_label('Тема решения').select_option(label='Полнота расчёта')
    shot('coverage60','[data-board250]')
    review.get_by_label('Тема решения').select_option(label='Источники')
    review.get_by_label('Магазин решения').select_option(label='Ozon · Учебный магазин')
    assert export()==before
    from pathlib import Path
    from pypdf import PdfReader
    page.evaluate("window.print=()=>{}")
    review.get_by_text('PDF решений',exact=True).click()
    printed=page.locator('#decision-print')
    printed.wait_for(state='attached')
    def norm(s):
        return ''.join(s.replace('−','-').replace('\u00ad','').split())
    markup=norm(printed.text_content())
    for r in before:
        assert all(norm(v) in markup for v in [r[4],r[5],r[7]]),r
    dest=Path('output/pdf/pilot60.pdf')
    dest.parent.mkdir(exist_ok=True)
    page.pdf(path=dest,prefer_css_page_size=True,print_background=True)
    page.evaluate("dispatchEvent(new Event('afterprint'))")
    pdf=PdfReader(dest)
    document=norm(''.join(p.extract_text() for p in pdf.pages))
    assert all(norm(token) in document for token in ('125,00','29,00','+56,25 %','+16,00 %','WB','Ozon','Яндекс Маркет')),document[:380]
    print('PASS PDF pages',len(pdf.pages),'rows',len(before),flush=True)
    for label,amount,rate in [('Доставка','125,00','+56,25 %'),('Реклама после зачислений','29,00','+16,00 %')]:
        rows=[r for r in before if r[1].startswith('Ozon ·') and r[4]=='Источники · '+label and r[5]==amount]
        assert len(rows)==1 and rate in rows[0][6] and rows[0][7] in review.inner_text(),rows
    from collections import Counter
    print('PASS CSV60',Counter(r[3] for r in before),flush=True)
    review.get_by_text('Сбросить поиск',exact=True).click()
    queue=review.locator('[data-tasks500]')
    queue.locator('summary').first.click()
    shot('queue60','[data-board250]')
    buttons=queue.get_by_role('button',name='Открыть основание',exact=True)
    n=buttons.count()
    assert n
    for i in range(n):
        if i:queue.locator('summary').first.click()
        label=buttons.nth(i).locator('..').locator('p').last.inner_text()
        buttons.nth(i).click()
        evidence=review.locator('[data-line250]')
        assert evidence.count()==1 and label in evidence.inner_text(),label
        review.get_by_text('Сбросить поиск',exact=True).click()
    print('PASS exact sources',n,flush=True)
    return before


def replace60(page, host, box, upload, reports, initial, shot, csv, io):
    from test_native_finance_sku_charges import ozon_accruals
    files,period=reports('ozon')
    replacement=ozon_accruals('08','31',[
        ('l08','Услуги доставки','Логистика',-100,42,'P08',None),
        ('a08','Продвижение и реклама','Оплата за клик',-29,42,None,'123')])
    def scoped(rows, market):
        return sorted(r for r in rows if r[1].startswith(market+' ·') and r[4].startswith('Источники · '))
    for books,price in [(files,'125,00'),([files[0],replacement],'100,00')]:
        page.goto(host+'/dashboard/stores/ozon/import')
        box.wait_for()
        upload(books,period)
        page.goto(host+'/dashboard')
        board=page.locator('#owner-pulse [data-board250]')
        board.locator('summary').first.click()
        review=board.locator('[data-review250]')
        review.get_by_role('button',name='Разбор',exact=True).click()
        review.get_by_label('Тема решения').select_option(label='Источники')
        review.get_by_label('Магазин решения').select_option(label='Ozon · Учебный магазин')
        with page.expect_download() as dl:
            review.get_by_text('Выгрузить решения в CSV',exact=True).click()
        rows=list(csv.reader(io.StringIO(dl.value.path().read_text(encoding='utf-8-sig')),delimiter=';'))[1:]
        for market in ('WB','Яндекс Маркет'):
            assert scoped(rows,market)==scoped(initial,market) and scoped(rows,market),market
        assert [r[5] for r in scoped(rows,'Ozon') if r[4]=='Источники · Доставка']==[price],scoped(rows,'Ozon')
        if price=='100,00':
            assert '+25,00 %' in review.inner_text() and '+56,25 %' not in review.inner_text(),review.inner_text()
            shot('replace60','[data-board250]')
    print('PASS repeat, replacement, two unaffected stores',flush=True)

