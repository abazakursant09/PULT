"""Synthetic Ozon: seller inputs, penny adjustment, fresh browser profile."""
from test_mass87 import full87


def verify(page, browser, bridge, host, secret, upload, shot, out):
    def view(tab, section):
        tab.set_default_timeout(100000)
        panel = tab.locator('[data-money62]')
        panel.wait_for()
        tab.wait_for_function("()=>typeof window.flush369==='function'")
        tab.evaluate('()=>window.flush369()')
        panel.get_by_label('Магазин для сравнения').select_option(label='Ozon · Учебный магазин')
        panel.get_by_label('Подробный разбор').select_option(value=str(section))

    def capture(tab, name, cents):
        value = f'{cents//100},{cents%100:02}'
        tab.wait_for_function(r"""v=>document.querySelector('[data-detail62]')?.innerText.replace(/\s/g,'').includes(v+'₽')""",arg=value)
        detail = tab.locator('[data-detail62]')
        detail.scroll_into_view_if_needed()
        tab.screenshot(path=out / f'owner587-{name}.png')
        print('PASS 587', name, value, flush=True)

    page.set_default_timeout(100000)
    upload(full87('ozon',following=True),'')
    page.goto(host+'/dashboard')
    view(page,89)
    field=page.locator('[data-input82]')
    if field.get_attribute('open') is None:
        field.locator('summary').click()
    field.get_by_label('Себестоимость SKU',exact=True).fill('50')
    field.get_by_label('Расходы вне XLSX',exact=True).fill('1')
    field.get_by_label('Период цены').select_option(value='')
    field.get_by_role('checkbox').check()
    field.get_by_role('button',name='Заменить расходы для всех').click()
    view(page,143)
    form=page.locator('[data-profit239]')
    form.wait_for()
    for i, amount in enumerate(('10000','20000','3000')):
        form.locator(f'[name=cost{i}]').fill(amount)
    form.locator('button[type=submit]').click()
    page.evaluate('()=>window.flush369()')
    total=(1774800-177480-105600-79200-13200*51-33000)*100
    capture(page,'initial',total)
    form.locator('[name=cost2]').fill('3000,01')
    form.locator('button[type=submit]').click()
    page.evaluate('()=>window.flush369()')
    capture(page,'adjusted',total-1)
    ctx=browser.new_context(viewport=dict(width=1360,height=920),service_workers='block')
    try:
        tab=ctx.new_page()
        tab.route('**/*',bridge)
        tab.goto(host+'/login?from=/dashboard')
        tab.locator('#login-email').fill('seller@example.com')
        tab.locator('#login-password').fill(secret)
        tab.locator('button[type=submit]').first.click()
        tab.wait_for_url(host+'/dashboard')
        view(tab,143)
        capture(tab,'fresh',total-1)
        assert tab.locator('[data-profit239] [name=cost2]').input_value()=='3000,01'
    finally:
        ctx.close()
