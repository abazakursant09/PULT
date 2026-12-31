from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import asyncio, json, csv, io
from datetime import datetime, timezone, timedelta
from playwright.sync_api import sync_playwright
from test_pilot_report import inputs, ALIASES
from tasks.native_finance.native_intake import build_configured_intake_preview
from tasks.native_finance.owner_plan import attach_plan
from test_unified_accruals import sample, PERIODS
from tasks.native_finance.summary_history import history

out=Path('output').resolve()
with TemporaryDirectory() as tmp, sync_playwright() as pw:
    d=Path(tmp)
    bundles,snapshots,funds,extras=inputs(d)
    from test_promo_cycle import add_cycle
    add_cycle(snapshots,extras)
    registry=d/'all.json'
    registry.write_text(json.dumps(dict(version=1,exports=[dict(r,export_ref=r['market']+'-'+r['export_ref']) for *_,p in bundles for r in json.loads(Path(p).read_text())['exports']])))
    config=d/'supply.json'
    config.write_text(json.dumps(dict(version=1,expires=(datetime.now(timezone.utc)+timedelta(days=1)).isoformat(),
        shops=[dict(s,id=m) for (m,k),s in snapshots.items()],funds=funds)))
    async def owned(key):
        return SimpleNamespace(marketplace=key,external_store_id=funds['stores'][key]),None
    browser=pw.chromium.launch(channel='chrome',headless=True,args=['--disable-background-networking'])
    for market,shop,books,periods,_ in bundles:
        alias=ALIASES[market]
        channel=('synthetic',alias,market,shop)
        def calculate(files,dates,save):
            import base64
            files=list(map(base64.b64decode,files))
            result=build_configured_intake_preview(market,shop,files,dates,reviewed_path=registry)
            from concurrent.futures import ThreadPoolExecutor
            with ThreadPoolExecutor(max_workers=1) as pool:
                pool.submit(asyncio.run,attach_plan(result,files,market,market,shop,config,registry,owned)).result()
            if dates==periods:
                assert len(result.get('pilotSections',[]))>=3, result.get('ownerPlan',{}).get('hold')
            if save:
                result['history']=history(d/'history.sqlite',channel,result,files)
            return json.loads(json.dumps(result,default=str))
        page=browser.new_page(viewport=dict(width=1360,height=920),offline=True)
        page.set_default_timeout(18000)
        page.on('pageerror',lambda e: print('ERROR',e))
        page.expose_function('calculate',calculate)
        page.expose_function('saved',lambda: history(d/'history.sqlite',channel))
        page.goto((out/'stock-check.html').as_uri()+'#'+market)
        box=page.locator('section[aria-label="Предпросмотр финансовых отчётов XLSX"]')
        def upload(files,period):
            box.locator('input[type=file]').set_input_files([dict(name=f'{alias}-{i}.xlsx',mimeType='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer=b) for i,b in enumerate(files)])
            assert not page.locator('[data-owner]').count()
            for field,value in zip(box.locator('input[type=date]').all(),period.replace('/',',').split(',')):
                field.fill(value)
            box.get_by_text('Сверить XLSX',exact=True).click()
            page.locator('[data-owner], [role=alert]').first.wait_for()
            if box.locator('[role=alert]').count(): raise ValueError(box.locator('[role=alert]').inner_text())
        def shot(selector,name):
            page.evaluate("document.fonts.ready")
            page.locator(selector).first.evaluate("e=>e.scrollIntoView({block:'start',behavior:'instant'})")
            page.wait_for_timeout(350)
            page.screenshot(path=out/(name+'.png'))
        upload(books,periods)
        shot('[data-owner]',alias+'-stock')
        shot('[data-section="owner-logistics"]',alias+'-delivery') if page.locator('[data-section="owner-logistics"]').count() else None
        if alias=='wb': shot('#supply-plan','stock-supply')
        if alias=='ym': shot('[data-section="pilot-impact-ads"]','stock-ads')
        cost=page.locator('#costs')
        if cost.count():
            cost.locator('details').first.evaluate('e=>e.open=true')
            cost.locator('input').first.fill('98765,43')
            page.emulate_media(media='print')
            assert not cost.is_visible()
            page.emulate_media(media='screen')
        with page.expect_download() as download:
            box.get_by_text('Скачать сверку CSV').click()
        raw=download.value.path().read_text(encoding='utf-8-sig')
        assert '98765,43' not in raw and '98 765,43' not in raw
        assert all(len(r)==15 for r in csv.reader(io.StringIO(raw),delimiter=';'))
        print(alias, 'CSV OK',cost.count(),flush=True)
        upload(books[::-1],periods)
        if cost.count(): assert cost.locator('input').first.input_value()==''
        if alias=='ozon':
            plan=page.locator('#promo-allocation')
            assert 'Факт общего плана минус цель' in plan.inner_text(),plan.inner_text()[-500:]
            assert '75,00' in raw and 'Факт общего плана минус цель' in raw
            shot('#promo-allocation','stock-promo')
            shot('#promo-allocation p:has-text("Факт общего плана минус цель")','stock-fact')
            box.get_by_label('Сохранить сводку',exact=False).check()
            from test_native_finance_sku_fixtures import book
            def month(m,end,fee):
                rows=[[f"Период: с 01.{m}.2026 по {end}.{m}.2026"],["ID магазина","7100"],
                    ["ID начисления","Дата начисления","Группа услуг","Тип начисления","Сумма итого, руб.","SKU","Группа товаров","Количество"]]
                for i in range(4):
                    sale=100+i*10 if m=='09' else 110+i*5
                    for j,(group,kind,value) in enumerate([("Продажи","Сумма реализации",sale),
                                                            ("Услуги доставки","Логистика",fee)]):
                        rows.append([str(i*2+j+1),f"2026-{m}-{3+i*7:02}","{}".format(group),kind,
                                     value,42+i%2,["Книги","Игры"][i%2],1])
                return book(rows)
            upload([month('09','30',-20),month('10','31',-25)],PERIODS)
            assert 'Группа: Книги' in page.locator('#families').inner_text()
            assert '22.09–28.09 / 22.10–28.10 (-10,00 ₽)' in page.locator('#weeks').inner_text()
            assert '+20,00 ₽' in page.locator('#statement').text_content()
            shot('#statement','stock-comparison')
            shot('#weeks','stock-weeks')
            page.reload()
            page.get_by_text('Сохранённые сверки магазина',exact=False).first.click()
            assert '+20,00 ₽' in box.inner_text() and not page.locator('#statement').count()
            shot('details.l-owner','stock-history')
        else:
            assert history(d/'history.sqlite',channel)==[]
        page.close()
    browser.close()
