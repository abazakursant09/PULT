import csv,io
from test_history203 import financial,inventory
from books65 import books65
from test_native_finance_reviewed_registry import _replace

def run67(page,host,box,upload,shot,login,logout):
    panel=page.locator('[data-money62]')
    def send(m,files):
        page.goto(host+'/dashboard/stores/'+m+'/import')
        box.wait_for()
        upload(files,'')
    def view(i):
        if i in (0,21,26,33):
            panel.locator(f'[data-view62="{i}"]').click(timeout=5000)
        else:
            panel.get_by_label('Подробный разбор').select_option(value=str(i))
    def prepare_budget():
        view(30)
        for i in (0,1):
            panel.locator('[data-option62]').nth(i).click()
            for label,value in [('Доступно, шт.','0'),('В пути, шт.','0'),('До выплаты, дней','15')]:
                panel.get_by_label(label,exact=True).fill(value)
            panel.get_by_text('Учесть запас',exact=True).click()
        view(26)
        for label,value in [('Деньги, ₽','350'),('Резерв, ₽','0'),('Платежи до выплаты, ₽','0'),('Срок вложения, дней','30')]:
            panel.get_by_label(label,exact=True).fill(value)
        panel.get_by_text('Распределить',exact=True).click()
    def home():
        page.goto(host+'/dashboard')
        panel.wait_for()
        panel.get_by_label('Магазин для сравнения').select_option(value='ozon')
        view(22)
    def save(name):
        print(name,panel.inner_text()[-900:],flush=True)
        shot(name,'[data-money62]')
    def export():
        board=page.locator('[data-board250]')
        board.locator('summary').first.click()
        with page.expect_download() as dl:
            board.get_by_text('Выгрузить решения в CSV',exact=True).click()
        rows=list(csv.reader(io.StringIO(dl.value.path().read_text(encoding='utf-8-sig')),delimiter=';'))
        return [(r[2],r[5]) for r in rows if r[0]=='Деньги продавца' and r[4].startswith('Рейтинг товаров ·')]
    docs,_=books65('ozon')
    for m in ['wildberries','yandex']:
        send(m,financial(m)+inventory(m))
    send('ozon',[docs[1],docs[0],docs[1]])
    home()
    assert '126,00' not in panel.inner_text()
    view(21)
    for sku,cost in [('42','100'),('43','300')]:
        panel.locator('[data-option62]').filter(has_text=sku).first.click()
        panel.get_by_label('Себестоимость за штуку').fill(cost)
        panel.get_by_text('Пересчитать',exact=True).click()
    view(22)
    save('rank')
    assert '126,00' in panel.inner_text()
    view(24)
    save('price')
    assert '236,25' in panel.inner_text()
    view(25)
    save('ads')
    assert '145,00' in panel.inner_text()
    prepare_budget()
    save('buy')
    assert '150,00' in panel.inner_text()
    view(27)
    save('plan')
    assert '99,00' in panel.inner_text()
    first=export()
    print('rank',first,flush=True)
    assert sorted(first)==sorted([('321',''),('42','126,00'),('43','10,00'),('test-sku','')])
    logout()
    login()
    box.wait_for()
    send('ozon',[docs[0],_replace(docs[1],('>-105<','>-505<'))])
    home()
    view(23)
    save('loss')
    assert '274,00' in panel.inner_text()
    prepare_budget()
    save('newbuy')
    assert '50,00' in panel.inner_text() and '300,00' in panel.inner_text()
    view(27)
    save('change')
    assert '499,00' in panel.inner_text()
    assert 'сравните число доставок' in panel.inner_text()
    assert 'доставка −445,00' in panel.inner_text() and 'продажи −50,00' in panel.inner_text() and 'реклама −4,00' in panel.inner_text()
    page.set_viewport_size({'width':390,'height':844})
    assert panel.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
    save('mobile')
    page.set_viewport_size({'width':1360,'height':920})
    panel.get_by_label('Магазин для сравнения').select_option(value='')
    view(22)
    save('all')
    assert sorted(export())==sorted([('321',''),('42','-274,00'),('43','10,00'),('test-sku','')])
    print('PASS seller67',flush=True)
