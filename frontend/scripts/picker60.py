"""Offline navigation check for the three synthetic stores seeded by journey.py."""


def picker60(page, host):
    """Call after login() on the desktop journey page. No files are submitted."""
    dashboard = host.rstrip('/') + '/dashboard'
    rail = page.locator('aside.s-rail')
    main = page.locator('main.s-main')

    def home():
        rail.locator('a.s-nav[href="/dashboard"]').click()
        page.wait_for_url(dashboard)
        # PulseHome may hide the overview link once its own navigation mounts.
        rail.locator('a.s-nav.on[href="/dashboard"]').wait_for(state='attached')

    if page.url != dashboard:
        home()
    for store, market in (('wildberries', 'Wildberries'), ('ozon', 'Ozon'), ('yandex', 'Яндекс Маркет')):
        rail.locator('a.s-nav[href="/dashboard/import"]').click()
        page.wait_for_url(dashboard + '/import')
        main.get_by_role('heading', name='Импорт данных', exact=True).wait_for()
        main.get_by_text('Сначала выберите магазин, в который загружаете данные', exact=True).wait_for()
        choices = main.get_by_role('link', name='Выбрать', exact=True)
        choices.first.wait_for()
        assert choices.count() == 3, 'Ожидались три активных учебных магазина'
        assert main.locator('input[type=file]').count() == 0, 'До выбора магазина загрузка недоступна'

        path = f'/dashboard/stores/{store}/import'
        row = main.locator('section.l-ledger .l-row').filter(has=page.locator(f'a[href="{path}"]'))
        assert row.locator('.l-c2').inner_text() == market, f'Неверная площадка для {store}'
        row.get_by_role('link', name='Выбрать', exact=True).click()
        page.wait_for_url(host.rstrip('/') + path)
        main.get_by_text('· ' + market, exact=True).wait_for()
        preview = main.locator('section[aria-label="Предпросмотр финансовых отчётов XLSX"]')
        preview.wait_for()
        preview.locator('input[type=file]').wait_for(state='attached')
        home()
