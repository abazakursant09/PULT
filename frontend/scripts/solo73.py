"""Первый магазин Ozon: создание, два периода загрузки и повторный вход."""

import csv
import io

from playwright.sync_api import expect

from books65 import books65
from empty72 import empty72
from test_native_finance_reviewed_registry import _replace


def solo73(page, host, box, upload, shot, login, logout, bind):
    empty72(page, host, shot)
    store_import = page.url
    bind()
    page.reload()
    box.wait_for()
    expect(page).to_have_url(store_import)

    panel = page.locator('[data-money62]')
    dashboard = host.rstrip('/') + '/dashboard'

    def home():
        page.locator('aside.s-rail a.s-nav[href="/dashboard"]').click()
        expect(page).to_have_url(dashboard)
        panel.wait_for()

    def results():
        panel.get_by_label('Подробный разбор').select_option(value='48')
        expect(panel.get_by_role('link', name='Загрузить отчёты магазина →')).to_be_visible()

    def check_csv():
        board = page.locator('[data-board250]')
        board.locator('summary').first.click()
        with page.expect_download() as download:
            board.get_by_text('Выгрузить решения в CSV', exact=True).click()
        text = download.value.path().read_text(encoding='utf-8-sig')
        rows = csv.reader(io.StringIO(text), delimiter=';')
        amounts = sorted(r[5] for r in rows if len(r) > 5 and r[4].startswith('Результат после загрузки ·'))
        assert amounts == ['-99,00', '40,00'], amounts

    docs, _ = books65('ozon')
    june = _replace(docs[0], ('31.07.2026', '30.06.2026'), ('01.07.2026', '01.06.2026'),
                    ('2026-07-25', '2026-06-25'), ('>07', '>06'))
    upload([june, docs[0]], '')
    expect(box.locator('[data-auto73="true"]')).to_be_visible()
    home()
    if panel.locator('[data-owner208]').count():
        panel.get_by_label('Подробный разбор').select_option(value='21')
    else:
        panel.locator('[data-view62="21"]').click()
    for index, cost in enumerate(('150', '180')):
        panel.locator('[data-option62]').nth(index).click()
        panel.get_by_label('Себестоимость за штуку', exact=True).fill(cost)
        panel.get_by_role('button', name='Пересчитать', exact=True).first.click()
    results()
    shot('solo73-before', '[data-money62]')

    panel.get_by_role('link', name='Загрузить отчёты магазина →').click()
    expect(page).to_have_url(store_import)
    box.wait_for()
    upload(docs, '')
    home()
    panel.get_by_label('Подробный разбор').select_option(label='Приоритеты по деньгам')
    shot('priority','[data-money62]')
    print('PRIORITY',panel.inner_text()[-950:],flush=True)
    assert 'Риск:' in panel.inner_text() and 'Выгода:' in panel.inner_text()
    assert '250,00 ₽ → 225,00 ₽' in panel.inner_text()
    results()
    print('FACTORS',panel.inner_text()[-1100:],flush=True)
    assert all(part in panel.inner_text() for part in ('продажи −50,00','доставка −45,00','реклама −4,00'))
    panel.locator('[data-detail62]').get_by_text('Строки XLSX',exact=True).click(timeout=5000)
    shot('sources','[data-money62]')
    panel.locator('[data-detail62]').get_by_text('Строки XLSX',exact=True).click()
    shot('solo73-after', '[data-money62]')
    check_csv()

    logout()
    login('other')
    expect(page).to_have_url(dashboard)
    panel.wait_for()
    results()
    shot('solo73-relogin', '[data-money62]')
    check_csv()
