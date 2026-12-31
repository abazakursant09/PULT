"""Three synthetic XLSX imports and a clean-profile dashboard round trip."""
import csv
from collections import Counter

from test_mass87 import full87


def verify(page, browser, bridge, host, secret, upload, shot, out):
    markets = {'wildberries': 'WB', 'ozon': 'Ozon', 'yandex': 'Яндекс'}
    box = 'section[aria-label="Предпросмотр финансовых отчётов XLSX"]'
    page.set_default_timeout(100000)
    for market in markets:
        page.goto(host + '/dashboard/stores/' + market + '/import')
        page.locator(box).wait_for()
        upload(full87(market), '')
        shot('572-import-' + market, box)
        print('PASS 572 XLSX', market, flush=True)

    def review(tab, stage):
        tab.set_default_timeout(100000)
        panel = tab.locator('[data-money62]')
        panel.wait_for()
        tab.wait_for_function("()=>typeof window.flush369==='function'")
        tab.evaluate('()=>window.flush369()')
        shops = panel.get_by_label('Магазин для сравнения')
        shops.locator('option').nth(3).wait_for(state='attached')
        labels = shops.locator('option').all_text_contents()
        assert len(labels) == 4, labels
        shops.select_option(index=0)
        if not panel.locator('[data-owner208]').count():
            panel.locator('[data-view62="0"]').click()
        overview = panel.locator('[data-owner208]')
        overview.locator('.s61grid').nth(2).wait_for()
        assert overview.locator('.s61grid').count() == 3

        def capture(name):
            panel.evaluate("e=>e.scrollIntoView({block:'start',behavior:'instant'})")
            tab.screenshot(path=out / f'markets572-{stage}-{name}.png')

        capture('all')
        panel.get_by_role('button', name='Вклад по SKU', exact=True).click()
        ids = set()
        for market, tag in markets.items():
            matches = [label for label in labels[1:] if tag in label]
            assert len(matches) == 1, labels
            selected, = shops.select_option(label=matches[0])
            assert selected and selected not in ids
            ids.add(selected)
            panel.get_by_label('Подробный разбор').select_option(value='89')
            detail = panel.locator('[data-detail62]')
            detail.wait_for()
            text = detail.inner_text()
            assert text.strip() and not any(t in text for t in ('NaN', 'undefined', 'Infinity')), market
            capture(market)
        shops.select_option(index=0)
        board = tab.locator('[data-board250]')
        download = board.get_by_text('Выгрузить решения в CSV', exact=True)
        if not download.is_visible():
            board.locator('summary').first.click()
        with tab.expect_download() as event:
            download.click()
        with event.value.path().open(encoding='utf-8-sig', newline='') as stream:
            reader = csv.reader(stream, delimiter=';')
            assert next(reader) == ['Направление', 'Магазин', 'SKU', 'Статус', 'Вывод', 'Сумма, ₽', 'Основание', 'Действие']
            records = Counter()
            products = {label: set() for label in labels[1:]}
            for row in reader:
                assert len(row) == 8 and row[3] and row[4], row[:5]
                if row[1] and row[2]:
                    assert row[1] in products, row[1]
                    products[row[1]].add(row[2])
                    records[tuple(row)] += 1
        counts = {name: len(items) for name, items in products.items()}
        assert all(counts.values()) and max(counts.values()) >= 400, counts
        print('PASS 572 CSV', stage, counts, flush=True)
        return records

    page.goto(host + '/dashboard')
    expected = review(page, 'initial')
    context = browser.new_context(viewport=dict(width=1360, height=920), service_workers='block')
    try:
        tab = context.new_page()
        tab.route('**/*', bridge)
        tab.goto(host + '/login?from=/dashboard')
        tab.locator('#login-email').fill('seller@example.com')
        tab.locator('#login-password').fill(secret)
        tab.locator('button[type=submit]').first.click()
        tab.wait_for_url(host + '/dashboard')
        actual = review(tab, 'login')
        assert actual == expected, (sum((expected-actual).values()), sum((actual-expected).values()))
        print('PASS 572 три магазина и CSV после входа', flush=True)
    finally:
        context.close()
