import csv,io,json

def inspect63(page,shot):
    panel=page.locator('[data-money62]')
    panel.wait_for()
    assert panel.locator('.s63totals button').count()==3
    print('owner',panel.inner_text()[:830],flush=True)
    first=panel.locator('[data-option62]').first.inner_text()
    assert '51,98' in first and 'Кружка' in first,first
    shot('owner','[data-money62]')
    panel.get_by_text('План восстановления →',exact=True).click()
    assert '51,98' in panel.locator('[data-detail62]').inner_text()
    shot('recover','[data-money62]')
    panel.get_by_label('Магазин для сравнения').select_option(value='')
    for i,name in [(7,'bridge'),(9,'budget')]:
        if i in (0,21,26,33):
            panel.locator(f'[data-view62="{i}"]').click(timeout=5000)
        else:
            panel.get_by_label('Подробный разбор').select_option(value=str(i))
        print(name,panel.inner_text()[-690:],flush=True)
        shot(name,'[data-money62]')
    panel.locator('[data-view62="0"]').click()
    page.set_viewport_size({'width':390,'height':844})
    assert panel.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
    shot('mobile','[data-money62]')
    page.set_viewport_size({'width':1360,'height':920})

def csv63(data):
    rows=[r for r in csv.reader(io.StringIO(data),delimiter=';') if r[0]=='Деньги продавца']
    def section(name):return [r for r in rows if r[4].startswith(name+' ·')]
    assert len(section('Итог магазина'))==3
    assert len(section('Из чего сложился итог'))==9
    assert len(section('Как вернуть вклад'))==3
    print('PASS csv63',len(rows),[(r[1],r[5]) for r in section('Итог магазина')],flush=True)

def cycle63(page,host,registry,config,box,upload,tab,shot):
    from test_delivery_watch import rounds
    from test_native_finance_reviewed_registry import _replace
    from test_owner_profit import prepare
    samples=rounds('wildberries')
    sku='Набор тарелок'
    for index in (0,0,1):
        files,dates=samples[index]
        if index: files=[_replace(f,('>63<','>40<')) for f in files]
        prepare('wildberries',(files,dates),registry,config)
        doc=json.loads(config.read_text())
        margin=doc['shops'][0]['supplements']['margin']
        margin['products']={sku:margin['products'][sku]}
        margin['rows']=[r for r in margin['rows'] if r['sku']==sku]
        for r in margin['rows']:
            i=r['period']
            if r['article']=='Логистика':r['amount']=[4000,7500,4000][index+i]
            if r['article']=='Прочие переменные':r['amount']=100
            if r['article']=='Продажи':
                r['price']=15000
                r['amount']=30000
            margin['products'][sku]['controls'][i][r['article']]['total']=r['amount']
        config.write_text(json.dumps(doc))
        page.goto(host+'/dashboard/stores/wildberries/import')
        box.wait_for()
        upload(files,dates)
        page.goto(host+'/dashboard')
        tab(7)
        area=page.locator('[data-market="wildberries"] section[aria-label="Вклад товаров"]')
        area.get_by_label(sku+' Ранее').fill('50')
        area.get_by_label(sku+' Сейчас').fill('51' if index else '50')
        area.get_by_text('Сохранить цены в браузере',exact=True).click()
        area.get_by_text('Цены сохранены в этом браузере.').wait_for()
        tab(0)
        board=page.locator('[data-money62]')
        board.get_by_label('Подробный разбор').select_option(value='5')
        print('cycle',index,board.inner_text()[:800],flush=True)
        if not index:
            assert 'не сверены' in board.inner_text()
            restore=page.locator('[data-restore239]')
            restore.locator('summary').first.click()
            if not restore.locator('[data-follow240]').count():
                print('restore',restore.inner_text()[:900],flush=True)
                restore.get_by_text('Выбрать вариант для сверки',exact=True).click()
                restore.get_by_role('button',name='Доставка за период',exact=False).click()
                restore.get_by_text('Сохранено для сверки.',exact=False).wait_for()
            else:
                assert 'тот же период' in restore.inner_text()
        else:
            result=board.locator('[data-detail62]').inner_text()
            assert all(n in result for n in ('35,00','33,00','2,00')),result
            assert 'закупка: −2,00' in result and 'доставка: +35,00' in result,result
            shot('fact','[data-money62]')
            board.get_by_label('Подробный разбор').select_option(value='10')
            shot('accuracy','[data-money62]')
            print('PASS cycle63',board.inner_text()[:740],flush=True)
