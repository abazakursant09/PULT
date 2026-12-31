import csv,io
from test_history203 import financial,inventory
from books65 import books65

def run71(page,host,box,upload,shot,login,logout):
    panel=page.locator('[data-money62]')
    def send(m,files):
        page.locator('aside.s-rail a.s-nav[href="/dashboard/import"]').click()
        page.locator(f'main.s-main a[href="/dashboard/stores/{m}/import"]').first.click()
        box.wait_for()
        upload(files,'')
    def view(i):
        if i in (0,21,26,33):panel.locator(f'[data-view62="{i}"]').click(timeout=5000)
        else:panel.get_by_label('Подробный разбор').select_option(value=str(i))
    def home():
        page.locator('aside.s-rail a.s-nav[href="/dashboard"]').click()
        panel.wait_for()
    def save(name):
        print(name,panel.inner_text()[-760:],flush=True)
        shot(name,'[data-money62]')
    def button(label):
        panel.get_by_role('button',name=label,exact=True).first.click(timeout=8000)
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
        rows=[r for r in records if len(r)>5]
        def sums(title):
            return sorted(r[5] for r in rows if r[4].startswith(title+' ·') and r[5])
        if sums('Итог собственника'):
            assert sums('Рейтинг товаров')==sums('Расчёт по товару')==['130,00','26,00']
            assert sums('Сверка сумм')==['156,00']
            assert '130,00' in sums('Отдача закупки')
        else:
            assert not sums('Сверка сумм')
        return sums('Итог собственника')
    docs,_=books65('ozon')
    assert not panel.count()
    send('ozon',docs+[docs[1]])
    home()
    button('Комплект отчётов')
    save('reports')
    view(37)
    assert '100,00' not in panel.inner_text()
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
    view(45)
    save('audit')
    assert '156,00' in panel.inner_text()
    view(30)
    for i in (0,1):
        pick(i)
        for label,n in [('Доступно, шт.',0),('В пути, шт.',0),('До выплаты, дней',12)]:
            if field(label).is_editable():field(label).fill(str(n))
        button('Учесть запас')
    def budget(due):
        view(26)
        for label,n in zip(['Деньги, ₽','Резерв, ₽','Платежи до выплаты, ₽','Срок вложения, дней'],[500,100,due,30]):
            field(label).fill(str(n))
        button('Распределить')
    budget(100)
    button('Отдача закупки')
    save('value')
    assert '130,00' in panel.inner_text()
    view(0)
    save('home')
    assert sorted(exported())==['100,00','156,00']
    budget(540)
    view(22)
    assert 'Развивать' not in panel.inner_text()
    view(44)
    save('gap')
    assert 'отложить' in panel.inner_text()
    logout()
    login()
    box.wait_for()
    home()
    view(37)
    assert '100,00' in panel.inner_text()
    for m in ['wildberries','yandex']:
        send(m,financial(m)+inventory(m))
    home()
    view(43)
    save('all')
    view(37)
    save('hold')
    assert 'за один период' in panel.inner_text()
    assert not any(exported())
    view(0)
    page.set_viewport_size({'width':390,'height':844})
    assert panel.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
    save('mobile')
    print('PASS seller71',flush=True)


