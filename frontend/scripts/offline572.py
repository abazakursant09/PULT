"""Synthetic browser verification with the local runner's bridge only."""
import json

from test_mass87 import full87


def verify(page, browser, bridge, host, secret, upload, shot, out):
    def view(tab, number):
        panel = tab.locator('[data-money62]')
        panel.wait_for(timeout=45000)
        tab.wait_for_function("()=>typeof window.flush369==='function'")
        tab.evaluate('()=>window.flush369()')
        assert tab.evaluate("()=>!('__history369' in window)")
        panel.get_by_label('Магазин для сравнения').select_option(label='Ozon · Учебный магазин')
        panel.get_by_label('Подробный разбор').select_option(value=str(number))

    def profit(tab, amount):
        tab.wait_for_function(r"""v=>document.querySelector('[data-detail62]')?.innerText
            .replace(/\s/g,'').includes(v)""", arg=amount, timeout=35000)

    def snapshot(tab):
        return tab.evaluate("""async()=>{
            const r=await fetch('/api/finance-history',{cache:'no-store'})
            if(!r.ok) throw Error('Нет подтверждения истории')
            const entries=Object.entries(await r.json()).filter(([k])=>k.startsWith('owner239:'))
            if(entries.length!==1) throw Error('Неоднозначная история расходов')
            const [key,row]=entries[0]
            return {key,revision:row.revision,value:row.value,local:localStorage.getItem(key)}
        }""")

    upload(full87('ozon', following=True), '')
    page.goto(host+'/dashboard')
    view(page, 89)
    costs = page.locator('[data-input82]')
    if costs.get_attribute('open') is None:
        costs.locator('summary').click()
    costs.get_by_label('Себестоимость SKU', exact=True).fill('50')
    costs.get_by_label('Расходы вне XLSX', exact=True).fill('1')
    costs.get_by_label('Период цены').select_option(value='')
    costs.get_by_role('checkbox').check()
    costs.get_by_role('button', name='Заменить расходы для всех').click()
    view(page, 143)
    form = page.locator('[data-profit239]')
    button = form.get_by_role('button', name='Пересчитать прибыль')
    for i, value in enumerate(['10000', '20000', '3000']):
        form.locator(f'[name=cost{i}]').fill(value)
    button.click()
    saved = form.get_by_text('Сохранено для этого магазина и периода.', exact=True)
    saved.wait_for()
    profit(page, '706320,00')
    before = snapshot(page)
    assert before['local'] == before['value'] and json.loads(before['value'])[2] == '3000'

    aborted = []
    def offline(route):
        if route.request.method == 'POST':
            aborted.append(route.request.post_data_json['key'])
            route.abort('internetdisconnected')
        else:
            route.fallback()  # GET still uses the runner's isolated bridge.

    pattern = '**/api/finance-history'
    page.route(pattern, offline)
    try:
        draft = form.locator('[name=cost2]')
        draft.fill('3001')
        button.click()
        warning = form.get_by_text('Изменения не сохранены', exact=False)
        warning.wait_for()
        assert aborted == [before['key']] and not saved.is_visible()
        assert draft.input_value() == '3001'
        assert page.evaluate('()=>window.flush369().then(()=>false,()=>true)')
        assert snapshot(page) == before
        profit(page, '706320,00')
        shot('offline572-unsaved', '[data-profit239]')
    finally:
        page.unroute(pattern, offline)

    with page.expect_response(lambda r: r.url.endswith('/api/finance-history')
                              and r.request.method == 'POST') as retry:
        button.click()
    assert retry.value.ok
    saved.wait_for()
    assert not warning.is_visible()
    profit(page, '706319,00')
    after = snapshot(page)
    assert after['key'] == before['key'] and after['revision'] == before['revision'] + 1
    assert after['local'] == after['value'] and json.loads(after['value'])[2] == '3001'
    shot('offline572-retry', '[data-profit239]')
    page.reload()
    view(page, 143)
    profit(page, '706319,00')
    assert snapshot(page) == after and draft.input_value() == '3001'
    shot('offline572-reload', '[data-profit239]')

    context = browser.new_context(viewport=dict(width=1360, height=920), service_workers='block')
    try:
        fresh = context.new_page()
        fresh.route('**/*', bridge)
        fresh.goto(host+'/login?from=/dashboard')
        fresh.locator('#login-email').fill('seller@example.com')
        fresh.locator('#login-password').fill(secret)
        fresh.locator('button[type=submit]').first.click()
        fresh.wait_for_url(host+'/dashboard')
        view(fresh, 143)
        profit(fresh, '706319,00')
        assert snapshot(fresh) == after
        restored = fresh.locator('[data-profit239]')
        assert restored.locator('[name=cost2]').input_value() == '3001'
        restored.screenshot(path=out/'offline572-login.png')
        print('PASS 572 offline rollback, retry, reload and fresh login', flush=True)
    finally:
        context.close()
    browser.close()
