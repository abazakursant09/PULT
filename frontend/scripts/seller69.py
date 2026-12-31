import csv,io
from test_history203 import financial,inventory
from test_native_finance_sku_charges import book
from books65 import books65
from test_native_finance_reviewed_registry import _replace

def run69(page,host,box,upload,shot,login,logout):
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
        print(name,panel.inner_text()[-1100:],flush=True)
        shot(name,'[data-money62]')
    def button(label):
        panel.get_by_text(label,exact=True).first.click(timeout=4500)
    def field(label):
        return panel.get_by_label(label,exact=True)
    def cash(due):
        for label,n in zip(['Деньги, ₽','Резерв, ₽','Платежи до выплаты, ₽','Срок вложения, дней'],[500,100,due,90]):
            field(label).fill(str(n))
        button('Распределить')
    def pick(i):
        panel.locator('[data-option62]').nth(i).click()
    docs,_=books65('ozon')
    june=_replace(docs[0],('31.07.2026','30.06.2026'),('01.07.2026','01.06.2026'),('2026-07-25','2026-06-25'),('>07','>06'))
    stock=book([['Остатки на складах Ozon'],['ID магазина','7100'],['Дата остатков','2026-07-31'],
        ['SKU','Склад','Доступно к продаже','В резерве','В пути'],[42,'Север',0,5,0],[43,'Юг',1,3,2]])
    for m in ['wildberries','yandex']:
        send(m,financial(m)+inventory(m))
    send('ozon',[june,docs[0],stock])
    home()
    field('Магазин для сравнения').select_option(value='ozon')
    view(21)
    for idx,cost in enumerate([150,180]):
        pick(idx)
        field('Себестоимость за штуку').fill(str(cost))
        button('Пересчитать')
    view(30)
    save('stock')
    for idx,n in enumerate([25,12]):
        pick(idx)
        for label,v in [('Доступно, шт.',idx),('В пути, шт.',idx*2)]:
            assert field(label).input_value()==str(v) and not field(label).is_editable()
        assert field('До выплаты, дней').input_value()==''
        field('До выплаты, дней').fill(str(n))
        button('Учесть запас')
    save('filled')
    view(26)
    cash(540)
    view(0)
    save('gap')
    assert 'кассового разрыва' in panel.inner_text()
    view(26)
    cash(100)
    assert '125,00' in panel.inner_text()
    button('Зафиксировать прогноз')
    view(35)
    save('cycles')
    assert all(str(n)+' дней' in panel.inner_text() for n in [30,60,90])
    view(36)
    save('portfolio')
    logout()
    login()
    box.wait_for()
    send('ozon',docs)
    home()
    save('home')
    assert 'Недобор вклада' in panel.inner_text() and '99,00' in panel.inner_text()
    assert '250,00 ₽ → 225,00 ₽' in panel.inner_text()
    button('Разобрать недобор →')
    save('why')
    assert all(v in panel.inner_text() for v in ['45,00','50,00','4,00'])
    view(34)
    save('adjust')
    assert '26,00' in panel.inner_text()
    view(0)
    page.set_viewport_size({'width':390,'height':844})
    assert panel.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
    save('mobile')
    page.set_viewport_size({'width':1360,'height':920})
    board=page.locator('[data-board250]')
    board.locator('summary').first.click()
    with page.expect_download() as dl:
        board.get_by_text('Выгрузить решения в CSV',exact=True).click()
    records=csv.reader(io.StringIO(dl.value.path().read_text(encoding='utf-8-sig')),delimiter=';')
    assert any(r[4].startswith('Почему не сошёлся план ·') and r[5]=='-99,00' for r in records if len(r)>5)
    print('PASS seller69',flush=True)
