import csv,io
from test_history203 import financial,inventory
from books65 import books65
from test_native_finance_reviewed_registry import _replace

def run68(page,host,box,upload,shot,login,logout):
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
    def home():
        page.goto(host+'/dashboard')
        panel.wait_for()
        panel.get_by_label('Магазин для сравнения').select_option(value='ozon')
    def save(name):
        print(name,panel.inner_text()[-850:],flush=True)
        shot(name,'[data-money62]')
    def button(label):
        panel.get_by_text(label,exact=True).first.click(timeout=4500)
    def fields(labels,values):
        for name,val in zip(labels,values):
            panel.get_by_label(name,exact=True).fill(str(val),timeout=4500)
    def cash(due,term):
        fields(['Деньги, ₽','Резерв, ₽','Платежи до выплаты, ₽','Срок вложения, дней'],[500,100,due,term])
        button('Распределить')
    def pick(i):
        panel.locator('[data-option62]').nth(i).click()
    def stock(n,days):
        fields(['Доступно, шт.','В пути, шт.','До выплаты, дней'],[n,0,days])
        button('Учесть запас')
    def export():
        board=page.locator('[data-board250]')
        board.locator('summary').first.click()
        with page.expect_download() as dl:
            board.get_by_text('Выгрузить решения в CSV',exact=True).click()
        rows=list(csv.reader(io.StringIO(dl.value.path().read_text(encoding='utf-8-sig')),delimiter=';'))
        return [(r[2],r[5]) for r in rows if r[0]=='Деньги продавца' and r[4].startswith('Бюджет закупки ·') and r[5]]
    docs,_=books65('ozon')
    june=_replace(docs[0],('31.07.2026','30.06.2026'),('01.07.2026','01.06.2026'),('2026-07-25','2026-06-25'),('>07','>06'))
    for m in ['wildberries','yandex']:
        send(m,financial(m)+inventory(m))
    send('ozon',[june,docs[0]])
    home()
    view(21)
    for idx,cost in enumerate([150,180]):
        pick(idx)
        fields(['Себестоимость за штуку'],[cost])
        button('Пересчитать')
    view(22)
    view(26)
    assert 'Зафиксировать прогноз' not in panel.inner_text()
    view(30)
    stock(3,25)
    save('stock')
    assert 'затоваривания' in panel.inner_text()
    pick(1)
    stock(0,12)
    view(29)
    save('speed')
    view(28)
    cash(540,30)
    pick(1)
    save('gap')
    assert '40,00' in panel.inner_text()
    view(26)
    assert 'Зафиксировать прогноз' not in panel.inner_text()
    cash(100,30)
    assert '180,00' in panel.inner_text()
    view(30)
    pick(0)
    stock(0,25)
    view(26)
    cash(100,15)
    save('fast')
    assert '180,00' in panel.inner_text()
    cash(100,30)
    save('best')
    assert '125,00' in panel.inner_text()
    button('Зафиксировать прогноз')
    assert 'Прогноз сохранён' in panel.inner_text()
    button('Зафиксировать прогноз')
    assert 'не изменён' in panel.inner_text()
    assert export()==[('42','300,00')]
    logout()
    login()
    box.wait_for()
    send('ozon',docs)
    home()
    view(22)
    view(26)
    assert 'Зафиксировать прогноз' not in panel.inner_text()
    view(32)
    save('actual')
    assert '99,00' in panel.inner_text() and '26,00' in panel.inner_text() and '125,00' in panel.inner_text()
    page.set_viewport_size({'width':390,'height':844})
    assert panel.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
    save('mobile')
    print('PASS seller68',flush=True)
