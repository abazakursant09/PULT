"""Синтетический Ozon: повтор и замена того же отчётного месяца."""

import csv
import io

from playwright.sync_api import expect

from books65 import books65
from test_native_finance_reviewed_registry import _replace


def solo74(page, host, box, upload, shot, login, logout):
    root = host.rstrip('/') + '/dashboard'
    panel = page.locator('[data-money62]')
    july, august = books65('ozon')[0]
    june = _replace(july, ('31.07.2026', '30.06.2026'), ('01.07.2026', '01.06.2026'),
                    ('2026-07-25', '2026-06-25'), ('>07', '>06'))
    corrected = _replace(august, ('>450<', '>440<'), ('>340<', '>280<'))
    assert corrected != august

    def home():
        if page.url != root:
            page.locator('aside.s-rail a.s-nav[href="/dashboard"]').click()
        expect(page).to_have_url(root)
        panel.wait_for()

    def results():
        panel.get_by_label('Подробный разбор').select_option(value='48')

    def check(step, revised):
        results()
        if revised:
            expect(panel).to_contain_text('Изменение вклада не подтверждено')
        shot('solo74-' + step, '[data-money62]')
        board = page.locator('[data-board250]')
        board.locator('summary').first.click()
        with page.expect_download() as download:
            board.get_by_text('Выгрузить решения в CSV', exact=True).click()
        raw = download.value.path().read_text(encoding='utf-8-sig')
        records = list(csv.reader(io.StringIO(raw), delimiter=';'))

        def section(name):
            return [r for r in records if len(r) >= 8 and r[4].startswith(name + ' ·')]

        current = sorted((r[2], r[5]) for r in section('Расчёт по товару') if r[5])
        expected = [('42', '16,00'), ('43', '70,00')] if revised else [('42', '26,00'), ('43', '130,00')]
        assert current == expected, (step, current)
        changes = section('Результат после загрузки')
        if revised:
            # Замена августа — не следующее окно. Старый рост и суммы недопустимы.
            assert changes and all(not r[5] and 'не подтверждено' in r[4] for r in changes), (step, changes)
        else:
            assert sorted((r[2], r[5]) for r in changes) == [('42', '-99,00'), ('43', '40,00')], (step, changes)

    expect(page).to_have_url(root)
    page.locator('aside.s-rail a.s-nav[href="/dashboard/import"]').click()
    page.locator('main.s-main a[href="/dashboard/stores/ozon/import"]').first.click()
    box.wait_for()
    upload([june, july], '')
    home()
    panel.locator('[data-view62="21"]').click()
    for index, cost in enumerate(('150', '180')):
        panel.locator('[data-option62]').nth(index).click()
        panel.get_by_label('Себестоимость за штуку', exact=True).fill(cost)
        panel.get_by_role('button', name='Пересчитать', exact=True).first.click()
    results()
    shot('solo74-before', '[data-money62]')

    for step, report in [('after', august), ('repeat', august), ('corrected', corrected)]:
        panel.get_by_role('link', name='Загрузить отчёты магазина →').click()
        expect(page).to_have_url(root + '/stores/ozon/import')
        box.wait_for()
        upload([july, report], '')
        home()
        check(step, step == 'corrected')

    logout()
    login()
    home()
    check('relogin', True)
