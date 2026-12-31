import csv,io

def inspect62(page,shot):
    box=page.locator('[data-money62]')
    box.wait_for(timeout=10000)
    market=box.locator('select')
    assert market.locator('option').count()==4
    for i,name in enumerate(('queue','growth','loss','savings','options','result')):
        if i in (0,21,26,33):
            box.locator(f'[data-view62="{i}"]').click(timeout=5000)
        else:
            box.get_by_label('Подробный разбор').select_option(value=str(i))
        if i==0:
            text=box.locator('[data-detail62]').inner_text()
            assert '5,00' in text and 'не выше 15,00' in text,text
        if i==2:
            assert '51,98' in box.inner_text() and '21,98' in box.inner_text()
        if i==3:
            box.locator('[data-option62]').nth(1).click()
        if i==5:
            assert 'План и факт не сверены' in box.inner_text()
        print(name,box.inner_text()[:690],flush=True)
        shot(name,'[data-money62]')
    box.locator('[data-view62="0"]').click()
    for m in ('wildberries','ozon','yandex'):
        market.select_option(value=m)
        items=box.locator('[data-option62]')
        assert 1<=items.count()<=3,box.inner_text()
        for item in items.all():
            item.click()
            assert 'Следующий шаг' in box.locator('[data-detail62]').inner_text()
    page.set_viewport_size({'width':390,'height':844})
    assert box.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
    shot('mobile','[data-money62]')
    page.set_viewport_size({'width':1360,'height':920})
    market.select_option(value='')

def csv62(data):
    rows=[r for r in csv.reader(io.StringIO(data),delimiter=';') if r[0]=='Деньги продавца']
    assert rows and all(len(r)==8 for r in rows)
    assert not any('С чего начать' in r[4] for r in rows)
    assert len(set((r[1],r[2]) for r in rows if r[2]))==9
    assert sorted(r[5] for r in rows if r[4].startswith('Потери по товарам ·'))==['-21,98','-21,98','-51,98']
    assert [r[5] for r in rows if r[2]=='Варежки' and r[4].startswith('Где сэкономить ·')]==['5,00']*3
    print('PASS money CSV',len(rows),flush=True)
