"""CASE572=session580: real login and history routes in the private pg570 journey."""
import json

from test_mass87 import full87


def verify(page, browser, bridge, host, secret, upload, shot, out):
    def api(tab, path='', body=None, status=200):
        code, result = tab.evaluate("""async ([path, body]) => {
            const response = await fetch('/api/finance-history' + path, {
                cache: 'no-store', credentials: 'include',
                ...(body ? {method:'POST', headers:{'Content-Type':'application/json'},
                            body:JSON.stringify(body)} : {})
            })
            return [response.status, await response.json()]
        }""", [path, body])
        assert code == status, (path, code, status)
        return result

    def mirror(tab):
        return tab.evaluate("""() => Object.fromEntries(Object.entries(localStorage)
            .filter(([k]) => /^(cost82|owner239|forecast87|choice148):/.test(k)))""")

    def login(tab, who, destination='/dashboard'):
        tab.goto(host + '/login?from=' + destination)
        tab.locator('#login-email').fill(who + '@example.com')
        tab.locator('#login-password').fill(secret)
        tab.locator('button[type=submit]').first.click()
        tab.wait_for_url(host + destination)

    def logout(tab):
        tab.goto(host + '/dashboard/account')
        tab.get_by_text('Выйти из аккаунта', exact=True).click()
        tab.wait_for_url('**/login')
        assert mirror(tab) == {}
        api(tab, status=401)

    def form(tab):
        panel = tab.locator('[data-money62]')
        panel.wait_for(timeout=45000)
        tab.wait_for_function("() => typeof window.flush369 === 'function'")
        tab.evaluate('() => window.flush369()')
        assert tab.evaluate("() => !('__history369' in window)")
        panel.get_by_label('Магазин для сравнения').select_option(label='Ozon · Учебный магазин')
        panel.get_by_label('Подробный разбор').select_option(value='143')
        return panel.locator('[data-profit239]')

    def check(tab, expected):
        editor = form(tab)
        key, rows = expected
        assert api(tab) == {key: rows[-1]}
        assert api(tab, '/revisions') == {key: len(rows)}
        assert api(tab, '/versions', {'key': key}) == rows
        assert mirror(tab) == {key: rows[-1]['value']}
        assert [editor.locator(f'[name=cost{i}]').input_value() for i in range(3)] == (
            json.loads(rows[-1]['value'])[:3])

    def denied(tab, foreign):
        key, rows = foreign
        api(tab, '/versions', {'key': key}, 403)
        api(tab, '', {'key': key, 'value': rows[0]['value'], 'expected': len(rows)}, 403)
        api(tab, '/restore', {'key': key, 'revision': 1, 'expected': len(rows)}, 403)

    files = full87('ozon', following=True)

    def write(store, amounts):
        assert api(page) == {} and mirror(page) == {}
        upload(files, '')
        page.goto(host + '/dashboard')
        editor = form(page)
        assert editor.locator('[name=cost2]').input_value() == ''
        rows = []
        for revision, amount in enumerate(amounts, 1):
            values = ['10000', '20000', amount]
            for i, value in enumerate(values):
                editor.locator(f'[name=cost{i}]').fill(value)
            with page.expect_response(lambda r: r.url == host + '/api/finance-history'
                                      and r.request.method == 'POST') as event:
                editor.get_by_role('button', name='Пересчитать прибыль').click()
            assert event.value.ok
            editor.get_by_text('Сохранено для этого магазина и периода.', exact=True).wait_for()
            payload = event.value.request.post_data_json
            key = payload['key']
            assert key.startswith('owner239:') and json.loads(key.split(':', 1)[1])[2] == store
            assert json.loads(payload['value'])[:3] == values
            rows.append(dict(value=payload['value'], revision=revision))
        check(page, (key, rows))
        return key, rows

    a = write('ozon', ['3000', '3001'])
    logout(page)
    login(page, 'other', '/dashboard/stores/other-ozon/import')
    denied(page, a)
    b = write('other-ozon', ['8000', '8001'])
    assert a[0] != b[0]
    logout(page)
    login(page, 'seller')
    denied(page, b)
    check(page, a)
    logout(page)

    for who, expected in [('other', b), ('seller', a)]:
        context = browser.new_context(service_workers='block', viewport=dict(width=1360, height=920))
        try:
            fresh = context.new_page()
            fresh.route('**/*', bridge)
            login(fresh, who)
            check(fresh, expected)
        finally:
            context.close()
    print('PASS 580 A -> B -> A, logout, denied cross-owner access and fresh logins', flush=True)
