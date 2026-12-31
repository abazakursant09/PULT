"""Local-only, isolated full statement acceptance with per-SKU reconciliation."""
import csv
import io
from decimal import Decimal


def run_full(kind,page,box,upload,shot):
    if kind=='wb':
        from test_wb73 import full73
        market='wildberries'
    else:
        from test_ym73 import full73
        market='yandex'
    docs=full73()
    page.locator('aside.s-rail a.s-nav[href="/dashboard/import"]').click()
    page.locator(f'main.s-main a[href="/dashboard/stores/{market}/import"]').first.click()
    box.wait_for()
    upload(docs,'')
    page.locator('aside.s-rail a.s-nav[href="/dashboard"]').click()
    panel=page.locator('[data-money62]')
    panel.wait_for()
    panel.locator('[data-view62="21"]').click()
    def field(label):
        return panel.get_by_label(label,exact=True)
    def click(name):
        panel.get_by_role('button',name=name,exact=True).first.click()
    def snap(name):
        print(name,panel.inner_text()[-1150:],flush=True)
        shot(name,'[data-money62]')
    snap('initial')
    for item in panel.locator('[data-option62]').all():
        item.click()
        field('Себестоимость за штуку').fill('10')
        click('Пересчитать')
    snap('sku')
    field('Подробный разбор').select_option(value='37')
    for label,n in [('Налоги, ₽','1,23'),('Постоянные, ₽','2'),('Прочие, ₽','0,77')]:
        field(label).fill(n)
    click('Учесть расходы')
    panel.locator('[data-option62]').nth(1).click()
    snap('owner')
    board=page.locator('[data-board250]')
    board.locator('summary').first.click()
    with page.expect_download() as event:
        board.get_by_text('Выгрузить решения в CSV',exact=True).click()
    rows=list(csv.reader(io.StringIO(event.value.path().read_text(encoding='utf-8-sig')),delimiter=';'))
    def amounts(title):
        return [Decimal(r[5].replace(',','.')) for r in rows if len(r)>5 and r[4].startswith(title+' ·') and r[5]]
    goods=amounts('Расчёт по товару')
    total=sum(goods)
    print('CSV',goods,amounts('Итог собственника'),flush=True)
    assert goods==[Decimal('804') if kind=='wb' else Decimal('-3')],goods
    assert sorted(goods)==sorted(amounts('Рейтинг товаров'))
    assert amounts('Сверка сумм')==[total]
    assert sorted(amounts('Итог собственника'))==[total-4,total]
    assert format(total-4,'.2f').replace('.',',') in panel.inner_text().replace('\xa0','').replace('\u202f','').replace('−','-')

