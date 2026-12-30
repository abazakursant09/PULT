"""First store in a fresh synthetic journey workspace, using only the UI."""

import re

from playwright.sync_api import expect


def empty72(page, host, shot):
    root = host.rstrip('/') + '/dashboard'
    expect(page).to_have_url(root)
    upload = page.locator('a[href="/dashboard/import"]:visible').filter(has_text='Загрузить отчёт')
    expect(upload.first).to_be_visible()
    shot('empty72-home')
    upload.first.click()
    expect(page).to_have_url(root + '/import')
    expect(page.get_by_text('Нет ни одного активного магазина.', exact=True)).to_be_visible()
    page.get_by_role('link', name='Перейти к магазинам', exact=True).click()

    expect(page).to_have_url(root + '/stores')
    empty = page.get_by_text('Здесь появятся ваши магазины.', exact=True)
    expect(empty).to_be_visible()
    shot('empty72-stores')
    empty.locator('..').get_by_role('button', name='Добавить кабинет', exact=True).click()
    dialog = page.get_by_role('dialog', name='Добавить кабинет')
    name = 'Учебный кабинет 72'
    dialog.locator('#cab-mp').select_option('ozon')
    dialog.locator('#cab-label').fill(name)
    dialog.get_by_role('radio', name='Работать через CSV').check()
    shot('empty72-form', '[role="dialog"]')
    dialog.get_by_role('button', name='Добавить кабинет', exact=True).click()
    expect(dialog).to_be_hidden()

    cabinet = page.get_by_role('link', name=name, exact=True)
    expect(cabinet).to_be_visible()
    href = cabinet.get_attribute('href')
    assert href and re.fullmatch(r'/dashboard/stores/[^/?#]+', href), href
    page.reload()
    expect(cabinet).to_have_attribute('href', href)
    expect(empty).to_have_count(0)
    imports = page.locator('a[href^="/dashboard/stores/"][href$="/import"]')
    expect(imports).to_have_count(1)
    expect(imports).to_have_attribute('href', href + '/import')
    shot('empty72-created', '.l-row')
    imports.click()
    expect(page).to_have_url(host.rstrip('/') + href + '/import')
    expect(page.locator('input[type="file"]').first).to_be_attached()
    expect(page.locator('[data-binding74="required"]')).to_be_visible(timeout=15000)
    shot('binding74','[data-binding74="required"]')
    shot('empty72-import')
