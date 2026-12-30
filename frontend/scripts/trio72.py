"""Синтетический сценарий после login() и picker60() в пустом кабинете."""

from books65 import books65
from test_history203 import financial


def trio72(page, host, box, upload, shot, login, logout):
    rail = page.locator('aside.s-rail')
    panel = page.locator('[data-money62]')
    detail = panel.locator('[data-detail62]')
    dashboard = host.rstrip('/') + '/dashboard'
    assert not panel.count(), 'Нужен пустой учебный кабинет'

    for market in ('ozon', 'wildberries', 'yandex'):
        # Для WB и ЯМ берём комплекты из test_wb66 и test_ym66 с привязкой к SKU.
        docs = books65(market)[0] if market == 'ozon' else financial(market)
        rail.locator('a.s-nav[href="/dashboard/import"]').click()
        path = f'/dashboard/stores/{market}/import'
        page.locator(f'main.s-main a[href="{path}"]').first.click()
        page.wait_for_url(host.rstrip('/') + path)
        box.wait_for()
        upload(docs, '')
        rail.locator('a.s-nav[href="/dashboard"]').click()
        page.wait_for_url(dashboard)
        panel.wait_for()

    panel.locator('[data-view62="21"]').click()
    panel.get_by_label('Магазин для сравнения', exact=True).select_option(value='')

    def check(market, sku, balance, units, cost):
        card = panel.locator('[data-option62]').filter(
            has=page.get_by_text(sku, exact=True))
        card.click(timeout=8000)
        amount = card.locator('.text-right b')
        assert amount.inner_text().split() == [f'+{balance},00', '₽'], (market, sku, card.inner_text())
        panel.get_by_label('Себестоимость за штуку', exact=True).fill(str(cost))
        panel.get_by_role('button', name='Пересчитать', exact=True).click()
        expected = balance if units is None else balance - units * cost
        marker = ('Цена сохранена, но без количества не применена' if units is None
                  else f'= {expected},00 ₽')
        detail.filter(has_text=marker).wait_for(timeout=8000)
        assert amount.inner_text().split() == [f'+{expected},00', '₽'], (market, sku, card.inner_text())
        text = detail.inner_text()
        if market == 'ozon':
            assert 'Вклад после себестоимости' in text and 'Порог цены:' in text, text
        else:
            assert 'Расчёт частичный' in text and 'Порог цены:' not in text, text
        shot(f'trio72-{market}-{sku}', '[data-money62]')

    check('ozon', '42', 450 - 105 - 19, 2, 150)
    check('ozon', '43', 340 - 20 - 10, 1, 180)
    check('wildberries', '321', 1000 - 75 - 10 - 3, 1, 500)
    check('yandex', 'test-sku', 89 + 4 - 1 - 70 - 5, None, 10)
    print('PASS trio72', flush=True)
