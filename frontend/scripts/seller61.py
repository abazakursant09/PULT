def review61(page,shot,csv,io):
    page.locator('[data-expenses64] > summary').click()
    panel=page.locator('[data-seller61]')
    choices=panel.locator('[data-change61]')
    assert 1<=choices.count()<=5,panel.inner_text()
    print('CHANGES',panel.inner_text()[:1100],flush=True)
    stores=set()
    for row in choices.all():
        row.click()
        store=row.get_attribute('data-store')
        stores.add(store)
        focus=panel.locator('[data-focus61]')
        assert 'Что проверить первым' in focus.inner_text() and 'Как оценить результат' in focus.inner_text()
        if store=='ozon' and row.get_attribute('data-kind')=='delivery':
            assert '56,25' in row.inner_text()
            shot('home61','#owner-pulse')
            focus.locator('summary').click()
            assert 'строки 4' in focus.inner_text().lower() and '+49,00' in focus.inner_text()
            shot('evidence61','[data-seller61]')
            print('EVIDENCE',focus.inner_text()[:1100],flush=True)
    assert stores=={'wildberries','ozon','yandex'},stores
    panel.locator('[data-files61]').click()
    docs=panel.locator('[data-need61]').all_inner_texts()
    assert len(docs)==6 and 'WB ·' not in panel.inner_text(),docs
    print('GUIDE',panel.inner_text()[:1200],flush=True)
    shot('guide61','[data-seller61]')
    panel.locator('[data-files61]').click()
    page.set_viewport_size({'width':390,'height':844})
    assert panel.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
    shot('phone61','[data-seller61]')
    page.set_viewport_size({'width':1360,'height':920})
    page.locator('[data-expenses64] > summary').click()
    page.locator('#owner-pulse [data-board250] summary').first.click()
    review=page.locator('#owner-pulse [data-review250]')
    with page.expect_download() as exported:
        review.get_by_text('Выгрузить решения в CSV',exact=True).click()
    data=exported.value.path().read_text(encoding='utf-8-sig')
    rows=list(csv.reader(io.StringIO(data),delimiter=';'))[1:]
    from collections import Counter
    print('CSV61',Counter(r[3] for r in rows),[r for r in rows if r[4].startswith('Изменение расходов ·')],flush=True)
    assert all(len(r)==8 for r in rows)
    assert [r[5] for r in rows if r[1].startswith('Ozon ·') and r[4].startswith('Изменение расходов ·')]==['49,00']
    return rows
