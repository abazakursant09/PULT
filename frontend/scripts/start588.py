"""Synthetic-only first use: a seller with no cabinets, three separate shop grants."""
import io
from contextlib import nullcontext
from pathlib import Path
import tempfile
import os
from unittest.mock import patch
from urllib.parse import urlsplit
from playwright.sync_api import expect
from test_economy12 import wb_case, ym_case
from books65 import books65
from scripts import issue_binding588


def exercise(page, host, uid, upload, out):
    assert host == "https://cabinet.test" and os.getenv('CASE572') == 'start588'
    page.set_default_timeout(60000)
    used = set()
    for market, external, files in [
        ('wildberries','7100',wb_case()), ('ozon','7100',books65('ozon')[0]),
        ('yandex','910703',ym_case())
    ]:
        page.goto(host + '/dashboard/stores')
        add = page.get_by_role('button', name='Добавить кабинет', exact=True)
        add.last.click()
        form = page.get_by_role('dialog', name='Добавить кабинет', exact=True)
        form.locator('#cab-mp').select_option(market)
        form.locator('#cab-label').fill('Учебный ' + market)
        form.get_by_role('radio', name='Работать через CSV').check()
        form.get_by_role('button', name='Добавить кабинет', exact=True).click()
        expect(form).to_be_hidden(timeout=30000)
        if market == 'yandex':
            page.get_by_role('button',name='Добавить магазин в кабинет').first.click()
            shop = page.get_by_role('dialog',name='Добавить магазин в кабинет')
            shop.locator('#ym-store-label').fill('Учебный ЯМ')
            shop.get_by_role('button',name='Добавить магазин',exact=True).click()
            expect(shop).to_be_hidden(timeout=30000)
        links = page.locator('a[href^="/dashboard/stores/"][href$="/import"]')
        expect(links).to_have_count(len(used)+1,timeout=30000)
        choices = [link for link in links.all() if link.get_attribute('href') not in used]
        assert len(choices)==1
        path = choices[0].get_attribute('href')
        used.add(path)
        choices[0].click()
        page.wait_for_url(host+path)
        key = urlsplit(page.url).path.split('/')[-2]
        field = page.get_by_label('Одноразовый код Пульта')
        account = 'synthetic-'+market
        terminal = io.StringIO()
        source = io.StringIO(account+'\n'+external+'\n')
        with tempfile.TemporaryDirectory(dir=out) as folder:
            path_grant=Path(folder).resolve()/'grant.json'
            with patch.object(issue_binding588,'_terminal',return_value=nullcontext((source,terminal))):
                assert issue_binding588.main(['--owner-user-id',uid,'--store-id',key,
                    '--external-account-id',account,'--external-store-id',external,
                    '--marketplace',market,'--output',str(path_grant)]) == 0
            code=terminal.getvalue().splitlines()[-1].split()[-1]
            grants=path_grant.read_text(encoding='utf8')
            assert code not in grants
        field.fill(code)
        with patch.dict(os.environ,STORE_BINDINGS_585_JSON=grants):
            with page.expect_response(lambda r:r.url.endswith('/confirm-binding')) as response:
                page.get_by_role('button',name='Подтвердить магазин',exact=True).click()
            assert response.value.status==200
        page.locator('[data-binding74]').wait_for(state='detached')
        page.locator('section[aria-label="Предпросмотр финансовых отчётов XLSX"] input[type=file]').first.wait_for(state='attached')
        upload(files,'')
        page.get_by_text('Скачать сверку CSV').scroll_into_view_if_needed()
        page.screenshot(path=out/f'start588-{market}.png')
        print('PASS 588 new shop + XLSX + CSV',market,len(files),flush=True)
    page.goto(host+'/dashboard')
    panel=page.locator('[data-money62]')
    panel.wait_for()
    expect(panel.get_by_label('Магазин для сравнения').locator('option')).to_have_count(4)
    cost=panel.locator('[data-owner208] .s61grid').filter(has_text='Заполните «Себестоимость SKU»')
    expect(cost).to_have_count(1)
    assert not cost.locator('[data-missing519]').count()
    assert 'себестоимост' in cost.locator('p').last.inner_text().lower()
    panel.scroll_into_view_if_needed()
    page.screenshot(path=out/'start588-all.png')
    print('PASS 588 three shops',flush=True)
