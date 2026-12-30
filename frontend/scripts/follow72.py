import csv,io
from test_native_finance_reviewed_registry import _replace
from books65 import books65

def follow72(page,host,box,upload,shot,login,logout):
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
        panel.get_by_role("button",name=label,exact=True).first.click(timeout=4500)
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
        return [r[5] for r in records if len(r)>5 and r[4].startswith('Результат после загрузки ·')]
    docs,_=books65('ozon')
    assert not panel.count()
    june=_replace(docs[0],('31.07.2026','30.06.2026'),('01.07.2026','01.06.2026'),('2026-07-25','2026-06-25'),('>07','>06'))
    page.locator('aside.s-rail a.s-nav[href="/dashboard/import"]').click()
    page.locator('main.s-main a[href="/dashboard/stores/ozon/import"]').first.click()
    box.wait_for()
    box.locator('input[type=file]').set_input_files([dict(name=f'test-{i}.xlsx',mimeType='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer=b) for i,b in enumerate([june,_replace(docs[0],('7100','7101'))])])
    box.get_by_text('Разделите файлы:',exact=False).wait_for(timeout=8000)
    assert box.get_by_text('Сверить XLSX',exact=True).is_disabled()
    shot('wrong-shop')
    upload([june,docs[0]],'')
    home()
    button('Комплект отчётов')
    save('reports')
    view(21)
    for idx,cost in enumerate([150,180]):
        pick(idx)
        field('Себестоимость за штуку').fill(str(cost))
        button('Пересчитать')
    view(48)
    save('before')
    for step in ['after','duplicate']:
        panel.get_by_role('link',name='Загрузить отчёты магазина →').click()
        box.wait_for()
        upload(docs,'')
        home()
        button('Приоритеты по деньгам')
        save('priorities-'+step)
        view(48)
        save(step)
        result=sorted(exported())
        print('RESULT',result,flush=True)
        assert result==['-99,00','40,00'],result
    logout()
    login()
    box.wait_for()
    home()
    view(48)
    assert sorted(exported())==result

