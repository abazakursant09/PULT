from test_economy12 import wb_case


def verify(page, browser, bridge, host, secret, upload, shot, out):
    page.set_default_timeout(60000)
    path='/dashboard/stores/wildberries/import'
    files=wb_case()
    for partial in (True,False):
        page.goto(host+path)
        upload(files[:-1] if partial else files,'')
        page.goto(host+'/dashboard')
        panel=page.locator('[data-money62]')
        panel.wait_for()
        panel.get_by_label('Подробный разбор').select_option(value='42')
        aside=panel.locator('[data-documents586]')
        print('INVENTORY',panel.inner_text()[-950:],flush=True)
        if partial:
            aside.wait_for(timeout=7000)
            assert 'Детализация WB' in aside.inner_text()
            assert 'Сводка WB' not in aside.inner_text()
            assert panel.locator('a[href="'+path+'"]').count()
            shot('missing587','[data-documents586]')
        else:
            assert not aside.count()
            shot('complete587','[data-detail62]')
        print('PASS 587 inventory',partial,flush=True)
