import csv,io
from test_history203 import financial,inventory
from books65 import books65
from test_native_finance_reviewed_registry import _replace

def run70(page,host,box,upload,shot,login,logout):
    panel=page.locator('[data-money62]')
    def send(m,files):
        page.goto(host+'/dashboard/stores/'+m+'/import')
        box.wait_for()
        upload(files,'')
    def view(i):
        if i in (0,21,26,33):panel.locator(f'[data-view62="{i}"]').click(timeout=5000)
        else:panel.get_by_label('Подробный разбор').select_option(value=str(i))
    def home():
        page.goto(host+'/dashboard')
        panel.wait_for()
    def save(name):
        print(name,panel.inner_text()[-760:],flush=True)
        shot(name,'[data-money62]')
    def button(label):
        panel.get_by_text(label,exact=True).first.click(timeout=4500)
    def field(label):
        return panel.get_by_label(label,exact=True)
    def pick(i):
        panel.locator('[data-option62]').nth(i).click(timeout=4000)
    def exported():
        board=page.locator('[data-board250]')
        board.locator('summary').first.click()
        with page.expect_download() as dl:
            board.get_by_text('Выгрузить решения в CSV',exact=True).click()
        records=csv.reader(io.StringIO(dl.value.path().read_text(encoding='utf-8-sig')),delimiter=';')
        return [r[5] for r in records if len(r)>5 and r[4].startswith('Итог собственника ·')]
    docs,_=books65('ozon')
    may=_replace(docs[0],('.07.2026','.05.2026'),('2026-07-25','2026-05-25'),('>07','>05'))
    june=_replace(docs[0],('31.07.2026','30.06.2026'),('01.07.2026','01.06.2026'),('2026-07-25','2026-06-25'),('>07','>06'))
    send('ozon',[may,june])
    send('ozon',[june,docs[0]])
    send('ozon',docs+[docs[1]])
    home()
    view(21)
    for idx,cost in enumerate([150,180]):
        pick(idx)
        field('Себестоимость за штуку').fill(str(cost))
        button('Пересчитать')
    view(37)
    for label,value in [('Налоги, ₽','12,34'),('Постоянные, ₽','40'),('Прочие, ₽','3,66')]:
        field(label).fill(value,timeout=4500)
    button('Учесть расходы')
    pick(1)
    save('profit')
    assert '100,00' in panel.inner_text() and '156,00' in panel.inner_text()
    for i,name in [(38,'loss'),(39,'price'),(40,'ads'),(41,'demand')]:
        view(i)
        save(name)
    assert 'Ориентир спроса' in panel.inner_text()
    view(0)
    save('home')
    assert 1<=panel.locator('[data-option62]').count()<=3
    assert sorted(exported())==['100,00','156,00']
    logout()
    login()
    box.wait_for()
    home()
    view(37)
    assert '100,00' in panel.inner_text()
    for m in ['wildberries','yandex']:
        send(m,financial(m)+inventory(m))
    home()
    save('all')
    view(37)
    save('hold')
    assert 'за один период' in panel.inner_text()
    assert not any(exported())
    view(0)
    page.set_viewport_size({'width':390,'height':844})
    assert panel.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
    save('mobile')
    print('PASS seller70',flush=True)
