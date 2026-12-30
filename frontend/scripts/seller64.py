def raw64(page,shot,rows):
    panel=page.locator('[data-money62]')
    totals=panel.locator('.s63totals button')
    print('totals64',totals.all_inner_texts(),flush=True)
    expected=['75,00','125,00' if rows else '100,00','100,00']
    assert totals.count()==3
    for i,m in enumerate(('WB','Ozon','Яндекс Маркет')):
        text=totals.nth(i).inner_text()
        assert m in text and expected[i] in text,text
        if rows:
            assert [r[5] for r in rows if r[1].startswith(m+' ·') and r[4]=='Из XLSX · Доставка']==[expected[i]]
    assert 'чего не хватает' in panel.locator('[data-net64]').inner_text()
    if rows:
        assert 'Как проверить' in panel.inner_text(),panel.inner_text()
        shot('direct','[data-money62]')
        for view,name in ((12,'profit'),(13,'claims'),(14,'cash')):
            if view in (0,21,26,33):
                panel.locator(f'[data-view62="{view}"]').click(timeout=5000)
            else:
                panel.get_by_label('Подробный разбор').select_option(value=str(view))
            print(name,panel.inner_text()[-470:],flush=True)
            shot(name,'[data-money62]')
    totals.nth(1).click()
    detail=panel.locator('[data-detail62]').inner_text()
    assert expected[1] in detail and 'Ozon' in detail and 'строки 4' in detail,detail
    if not rows:assert '125,00' not in panel.inner_text()
    shot('source' if rows else 'new','[data-money62]')
    panel.get_by_label('Магазин для сравнения').select_option(value='')
    panel.locator('[data-view62="0"]').click()
    print('PASS raw64',expected,flush=True)
