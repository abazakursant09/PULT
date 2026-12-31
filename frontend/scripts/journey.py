import os,secrets,asyncio,json,csv,io
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit
from functools import partial
from datetime import datetime,timezone,timedelta
from fastapi import FastAPI
from fastapi.testclient import TestClient
from playwright.sync_api import sync_playwright
pg570=bool(globals().get('cluster570'))
os.environ.update(APP_ENV='test',DATABASE_URL=globals().get('cluster570','sqlite+aiosqlite:///:memory:'),SECRET_KEY=secrets.token_hex(40))
from routers import auth,csv_import,store_catalog,native_finance,mfa
from database import Base,engine,AsyncSessionLocal,get_db
from dependencies import get_current_user
from models.user import User
from models.workspace import Workspace
from models.marketplace_account import MarketplaceAccount
from models.marketplace_store import MarketplaceStore
from config import settings
from test_pilot_report import inputs,ALIASES
from test_promo_cycle import add_cycle
from tasks.native_finance.native_intake import build_configured_intake_preview
from test_unified_accruals import PERIODS
from test_native_finance_sku_fixtures import book
out=Path('output').resolve()
host='https://cabinet.test'
secret=secrets.token_urlsafe(24)
calendar_users={}
async def seed():
    if pg570:
        assert engine.url.host=='127.0.0.1' and engine.url.username=='test570'
    else:
        assert str(engine.url)=='sqlite+aiosqlite:///:memory:'
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    async with AsyncSessionLocal() as db:
        for i in ['seller','other']:
            import uuid
            uid=str(uuid.uuid4())
            calendar_users[i]=uid
            db.add(User(id=uid,email=i+'@example.com',name='Тестовый продавец',hashed_password=auth.hash_password(secret),is_verified=True))
            if pg570:await db.flush()
            db.add(Workspace(id=i,owner_user_id=uid))
            if pg570:await db.flush()
        for m,s,*_ in bundles:
            if os.getenv('CASE572')=='start588':
                continue
            if os.getenv('CASE572')=='binding586' and m=='ozon':
                continue  # reserve the synthetic external ID for the new store
            db.add(MarketplaceAccount(id=m,marketplace=m,workspace_id='seller',identity_status='verified',external_account_id='acct-'+m,label='Тест'))
            if pg570:await db.flush()
            db.add(MarketplaceStore(id=m,marketplace=m,marketplace_account_id=m,store_key='primary' if m!='yandex' else 'ym',external_store_id=s,label='Учебный магазин'))
        if pg570 and os.getenv('CASE572') == 'session580':
            # Same external ID, label and XLSX as A, but a different workspace and owner.
            db.add(MarketplaceAccount(id='other-ozon', marketplace='ozon', workspace_id='other',
                identity_status='verified', external_account_id='synthetic-other', label='Тест'))
            await db.flush()
            db.add(MarketplaceStore(id='other-ozon', marketplace='ozon', marketplace_account_id='other-ozon',
                store_key='primary', external_store_id='7100', label='Учебный магазин'))
        await db.commit()
    if pg570:
        from finance569.pg570 import init570
        async with AsyncSessionLocal.begin() as db:await init570(db)
        await engine.dispose()
def month(m,end,fee):
    rows=[[f"Период: с 01.{m}.2026 по {end}.{m}.2026"],["ID магазина","7100"],
          ["ID начисления","Дата начисления","Группа услуг","Тип начисления","Сумма итого, руб.","SKU","Группа товаров","Количество"]]
    for i in range(4):
        for j,(group,kind,value) in enumerate([("Продажи","Сумма реализации",100+i*10),("Услуги доставки","Логистика",fee)]):
            rows.append([m+str(i*2+j+1),f"2026-{m}-{3+i*7:02}",group,kind,value,42+i%2,["Книги","Игры"][i%2],1])
    return book(rows)
with TemporaryDirectory() as tmp:
    d=Path(tmp)
    if os.getenv('SELF_HOME'):
        bundles=[('ozon','7100'),('wildberries','7100'),('yandex','910703')]
        registry=config=None
    else:
        bundles,snapshots,funds,extras=inputs(d)
        add_cycle(snapshots,extras)
        registry=d/'all.json'
        registry.write_text(json.dumps(dict(version=1,exports=[dict(r,export_ref=r['market']+'-'+r['export_ref']) for *_,p in bundles for r in json.loads(Path(p).read_text())['exports']])))
        config=d/'supply.json'
        config.write_text(json.dumps(dict(version=1,expires=(datetime.now(timezone.utc)+timedelta(days=1)).isoformat(),
            shops=[dict(s,id=m) for (m,k),s in snapshots.items()],funds=funds)))
    settings.native_finance_preview_enabled=True
    settings.native_finance_history_path=str(d/'history.sqlite')
    settings.native_finance_supply_path=str(config)
    settings.native_finance_reviewed_exports_path=str(registry)
    app=FastAPI()
    if pg570:
        from finance569.routes570 import router as pg_router
        app.include_router(pg_router,prefix='/api')
    if os.getenv('PICKER60'):
        from routers import marketplace_accounts
        app.include_router(marketplace_accounts.router,prefix='/api')
    if os.getenv('PULSE_HOME') or os.getenv('PROFIT_HOME') or os.getenv('SELF_HOME'):
        from routers import today,presentation
        app.include_router(today.router,prefix='/api')
        app.include_router(presentation.router,prefix='/api')
    if os.getenv('PULSE_HOME') or os.getenv('SELF_HOME'):
        settings.native_finance_supply_path=None
        settings.native_finance_reviewed_exports_path=None
        registry=None
    for router,prefix in [(auth.router,'/auth'),(mfa.router,'/auth/mfa'),(store_catalog.router,''),(csv_import.router,'')]:
        app.include_router(router,prefix='/api'+prefix)
    if os.getenv('SELLER74'):
        from tasks.native_finance.returns74 import preview74 as build_configured_intake_preview
    if os.getenv('SELLER76'):
        from tasks.native_finance.quality76 import preview76 as build_configured_intake_preview
    if os.getenv('SELLER77'):
        from tasks.native_finance.supply77 import preview77 as build_configured_intake_preview
    if os.getenv('SELLER78'):
        from tasks.native_finance.plan78 import preview78 as build_configured_intake_preview
    if os.getenv('SELLER79'):
        from tasks.native_finance.business79 import preview79 as build_configured_intake_preview
    if os.getenv('SELLER80'):
        from tasks.native_finance.business80 import preview80 as build_configured_intake_preview
    app.include_router(native_finance.build_preview_router(get_db=get_db,get_current_user=get_current_user,
        owned_active_store=csv_import._owned_active_store,intake_builder=partial(build_configured_intake_preview,reviewed_path=registry)),prefix='/api')
    asyncio.run(seed())
    print('seed OK',flush=True)
    with TestClient(app,base_url=host) as client,sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome',headless=True,args=['--disable-background-networking'])
        page=browser.new_context(viewport=dict(width=1360,height=920),service_workers='block').new_page()
        page.set_default_timeout(50000 if os.getenv('SELLER73') or os.getenv('SELLER74') or os.getenv('SELLER75') else 20000)
        page.on('pageerror',lambda e: print('JS error',e,flush=True))
        isolated=bool(os.getenv('PILOT268'))
        native568=isolated and bool(os.getenv('NATIVE568'))
        server569=isolated and bool(os.getenv('SERVER569'))
        if server569:
            assert not native568
            observed569={}
            from finance569.service import FinanceService
            from finance569.principal import principal
            def cookie569(tab):
                return '; '.join(c['name']+'='+c['value'] for c in tab.context.cookies(host) if c['httpOnly'])
            def resolve569(token):
                return client.portal.call(principal,token,AsyncSessionLocal)
        if isolated:
            from tempfile import mkdtemp
            from host449 import Host449
            archive=Path(mkdtemp(prefix='isolated508-',dir=out))/'history.sqlite'
            identity={}
            if server569:
                service569=FinanceService(archive,resolve569)
                sessions569={}
            def attach369(tab,other_session=None):
                if native568:return
                def history(source,entry=None):
                    if source['frame']!=tab.main_frame or not tab.url.startswith(host+'/dashboard') or not identity:
                        raise PermissionError('Нет активного входа')
                    session=other_session or identity['session']
                    if server569:
                        token,session=sessions569[tab]
                        if token!=observed569.get(tab):raise PermissionError('Войдите заново')
                    if entry is None:return session.read()
                    return session.put(entry[0],entry[1])
                tab.expose_binding('__history369',history)
            attach369(page)
        def bridge(route):
            r=route.request
            if not r.url.startswith(host+'/'):return route.abort()
            path=urlsplit(r.url).path
            if path.startswith('/api/'):
                if server569:
                    observed569[r.frame.page]=cookie569(r.frame.page)
                client.cookies.clear()
                from time import monotonic
                started = monotonic()
                response=client.request(r.method,r.url,headers=r.all_headers(),content=r.post_data_buffer)
                if r.method=='POST' and path.endswith('/preview'):
                    print('XLSX preview backend seconds:', round(monotonic()-started, 2), flush=True)
                print(r.method,path,response.status_code,flush=True)
                return route.fulfill(status=response.status_code,headers=dict(response.headers),body=response.content)
            if r.resource_type=='document':return route.fulfill(path=out/'journey.html',content_type='text/html')
            return route.abort()
        page.route('**/*',bridge)
        def shot(name,sel='body'):
            page.locator(sel).first.evaluate("e=>e.scrollIntoView({block:'start',behavior:'instant'})")
            page.wait_for_timeout(300)
            prefix='seller62-' if os.getenv('SELLER62') else 'seller61-' if os.getenv('SELLER61') else 'pilot60-' if os.getenv('PILOT60') else 'journey-'
            if os.getenv('SELLER63'):prefix='seller63-'
            if os.getenv('SELLER64'):prefix='seller64-'
            if os.getenv('SELLER65'):prefix='seller65-'
            if os.getenv('SELLER66'):prefix='seller66-'
            if os.getenv('SELLER67'):prefix='seller67-'
            if os.getenv('SELLER68'):prefix='seller68-'
            if os.getenv('SELLER69'):prefix='seller69-'
            if os.getenv('SELLER70'):prefix='seller70-'
            if os.getenv('SELLER71'):prefix='seller71-'
            if os.getenv('SELLER72'):prefix='seller72-'
            if os.getenv('SELLER73'):prefix='seller73-'+os.environ['SELLER73']+'-'
            if os.getenv('SELLER74'):prefix='seller74-'+os.environ['SELLER74']+'-'
            if os.getenv('SELLER75'):prefix='seller75-'+os.environ['SELLER75']+'-'
            if isolated:prefix='native568-' if native568 else 'pilot508-'
            if server569:prefix='server569-'
            if pg570:prefix='pg570-'
            if pg570 and os.getenv('CASE572') in ('markets','offline'):prefix='pg572-'+os.getenv('CASE572')+'-'
            page.screenshot(path=out/(prefix+name+'.png'))
        titles=['Итоги магазина','Логистика и расходы','Что изменили товары','Ассортимент','План действий','Сверка начислений','Группы и каталог','Себестоимость']
        def tab(i):
            page.locator('#decision-navigation').get_by_text(titles[i],exact=True).click()
            page.get_by_role('heading',name=titles[i],exact=True,level=1).wait_for()
            assert page.locator('#owner-pulse h1').inner_text()==titles[i]
        def login(user='seller'):
            destination='/dashboard' if os.getenv('SELLER72')=='empty' or os.getenv('SELLER73')=='solo' else '/dashboard/stores/ozon/import'
            page.goto(host+'/login?from='+destination)
            page.locator('#login-email').fill(user+'@example.com')
            if user=='seller':shot('login')
            page.locator('#login-password').fill(secret)
            page.locator('button[type=submit]').first.click()
            page.wait_for_url(host+destination)
            assert any(c['httpOnly'] for c in page.context.cookies())
            if isolated:
                authorized=[(m,m,s) for m,s,*_ in bundles] if user=='seller' else []
                if server569:
                    token=cookie569(page)
                    identity['session']=service569.connect(token)
                    sessions569[page]=(token,identity['session'])
                else:
                    identity['session']=Host449(archive,calendar_users[user],authorized)
        def logout():
            if isolated:
                page.evaluate('()=>window.flush369()')
                identity.pop('session').close()
            page.goto(host+'/dashboard/account')
            page.get_by_text('Выйти из аккаунта',exact=True).click()
            page.wait_for_url('**/login')
            assert page.evaluate("async()=> (await fetch('/api/native-finance/stores/ozon/preview')).status")==401
        box=page.locator('section[aria-label="Предпросмотр финансовых отчётов XLSX"]')
        def upload(files,period,save=True):
            box.locator('input[type=file]').set_input_files([dict(name=f'file-{i}.xlsx',mimeType='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer=b) for i,b in enumerate(files)])
            for field,value in zip(box.locator('input[type=date]').all(),period.replace('/',',').split(',')):field.fill(value)
            box.get_by_label('Сохранить сводку',exact=False).set_checked(save)
            box.locator('[data-confirm72]').or_(box.get_by_role('button',name='Сверить XLSX',exact=True).and_(page.locator(':enabled'))).first.wait_for(timeout=10000)
            if box.locator('[data-confirm72]').count():
                box.locator('[data-confirm72]').check(timeout=8000)
            elif os.getenv('SELLER73'):
                shot('matched')
            # The in-process TestClient blocks route.fulfill during the two-period import.
            # Limit only this synthetic scenario; keep UI and other test timeouts intact.
            budget = 120000 if pg570 and os.getenv('CASE572')=='session580' else None
            with page.expect_response(lambda r:r.request.method=='POST' and urlsplit(r.url).path.endswith('/preview'), timeout=budget) as reply:
                box.get_by_text('Сверить XLSX',exact=True).click()
            assert reply.value.ok,reply.value.text()[:220]
            box.get_by_text('Скачать сверку CSV').wait_for()
            with page.expect_download() as download:box.get_by_text('Скачать сверку CSV').click()
            raw=download.value.path().read_text(encoding='utf-8-sig')
            assert all(len(r)==15 for r in csv.reader(io.StringIO(raw),delimiter=';'))
            return raw
        from test_delivery_watch import rounds
        def enter(m,returning=False):
            login()
            if m!='ozon':
                box.wait_for()
                page.goto(host+f'/dashboard/stores/{m}/import')
            box.wait_for()
            if returning:
                assert 'Цель после затрат' in watch.inner_text()
        watch=page.locator('#delivery-watch')
        if os.getenv('CHECK_HOME'):
            from test_selfservice import read
            from importlib import import_module
            name=os.environ['CHECK_HOME']
            example=import_module(f'test_{name}_bridge200').example
            try:
                login()
                box.wait_for()
                checked=[]
                for market in ('ozon','wildberries','yandex'):
                    files=example(market)
                    if not files:continue
                    result=read(market,files[::-1]+[files[0]])['insights'][name]
                    assert result['status']=='ok',result
                    page.goto(host+f'/dashboard/stores/{market}/import')
                    box.wait_for()
                    upload(files[::-1]+[files[0]],'')
                    page.goto(host+'/dashboard')
                    tab(5)
                    sel=f'[data-market="{market}"] [data-check="{name}"]'
                    section=page.locator(sel)
                    section.wait_for(timeout=9000)
                    assert section.get_attribute('data-result')=='ok',section.inner_text()
                    section.locator('summary').click()
                    assert all(s in section.text_content() for s in result['lines']+result['refs']),section.inner_text()
                    shot('linked-'+name+'-'+market,sel)
                    checked.append(market)
                assert checked
                print('PASS linked XLSX',name,checked,flush=True)
            finally:
                browser.close()
            raise SystemExit(0)
        if os.getenv('SELF_HOME'):
            from test_owner_pulse import reports
            from test_economy12 import wb_case,ym_case
            try:
                login()
                box.wait_for()
                for m,label in [('wildberries','Детализация WB'),('yandex','Стоимость услуг ЯМ'),('ozon','Начисления Ozon')]:
                    page.goto(host+f'/dashboard/stores/{m}/import')
                    box.wait_for()
                    files=ym_case() if m=='yandex' else wb_case() if m!='ozon' else [month('09','30',-18),month('10','31',-22)]
                    if m=='wildberries':
                        overlap=files[2:]
                    if os.getenv('STOCK_HOME'):
                        from test_history203 import inventory
                        files.extend(inventory(m))
                    upload(files[::-1]+[files[0]],'')
                    status=box.locator('[aria-label="Статус каждого XLSX"]')
                    assert label in status.inner_text() and 'Повтор' in status.inner_text(),status.inner_text()
                    shot('self-'+m,'[aria-label="Статус каждого XLSX"]')
                logout()
                login()
                box.wait_for()
                page.goto(host+'/dashboard')
                sel='[data-market="ozon"] section[aria-label="Вклад товаров"]'
                area=page.locator(sel)
                tab(7)
                area.wait_for()
                for code in ('42','43'):
                    for period in ('Ранее','Сейчас'):
                        area.get_by_label(code+' '+period).fill('90')
                area.get_by_text('Профиль магазина ·',exact=False).click()
                for title,value in [('Цена закупки','95'),('В упаковке','3'),('Минимум единиц','4'),('Срок, дней','7'),('Отправка, ₽','30'),('Нужно единиц','5'),('Расходы периода','3'),('Налоги периода','2')]:
                    area.get_by_label(title).fill(value)
                area.get_by_text('Сохранить профиль и цены').click()
                area.get_by_text('Профиль сохранён',exact=False).wait_for()
                assert '6 ед. · 600,00' in area.inner_text()
                page.reload()
                tab(7)
                area.get_by_text('Профиль магазина ·',exact=False).click()
                assert area.get_by_label('Цена закупки').input_value()=='95'
                assert area.get_by_label('42 Сейчас').input_value()=='90'
                area.get_by_label('Нужно единиц').fill('5')
                assert 'видимым строкам: 7,00' in area.inner_text(),area.inner_text()
                if os.getenv('DEEP_HOME'):
                    page.evaluate("window.print=()=>{}")
                    for field,value in [('321 price','200'),('321 pack','2'),('test-sku price','8'),('test-sku qty','1')]:
                        page.get_by_label(field,exact=True).fill(value)
                    page.get_by_label('321 unit',exact=True).select_option('пара')
                    for market,fixed,tax in [('wildberries','30,25','10,50'),('yandex','3','2')]:
                        panel=page.locator(f'[data-market="{market}"]')
                        panel.get_by_label('Прочие расходы, ₽',exact=True).fill(fixed)
                        panel.get_by_label('Налоги, ₽',exact=True).fill(tax)
                        panel.get_by_text('Все товары и затраты',exact=False).click()
                    for button in page.get_by_text('Сохранить цены магазина',exact=True).all():
                        button.click()
                    page.get_by_text('Цены сохранены в аккаунте',exact=False).nth(1).wait_for(timeout=9000)
                    tab(4)
                    page.locator('[data-market="wildberries"]').get_by_text('Доставка · принять задачу',exact=False).click()
                    page.locator('[data-market="wildberries"]').get_by_text('Ждём следующий отчёт',exact=False).first.wait_for(timeout=9000)
                    for i in [6,7,0,1,2,3,4,5]:
                        tab(i)
                        active=page.locator('[data-market="ozon"]' if i==6 else f'[data-deep="{i}"]')
                        active.wait_for()
                        if i==6:
                            for code in ('42','43'):active.get_by_label('Группа '+code).fill('Общая')
                            active.get_by_text('Применить группы').click()
                            assert '−16,00' in active.inner_text(),active.inner_text()
                        if i==7:
                            for code in ('42','43'):active.get_by_label('Пробная цена '+code).fill('90')
                            assert '−4,00' in active.inner_text()
                        if i==2:assert '8,00' in active.inner_text()
                        if i==2:
                            assert '2 000,00' in page.locator('[data-market="wildberries"]').inner_text()
                            assert '89,00' in page.locator('[data-market="yandex"]').inner_text()
                        if i==0:
                            assert '1885,00' in ''.join(page.locator('[data-market="wildberries"]').inner_text().split())
                            assert 'остаток 19,00' in page.locator('[data-market="yandex"]').inner_text()
                            assert '1059,00' in ''.join(page.locator('[data-market="wildberries"]').inner_text().split())
                            assert 'После себестоимости 9,00' in page.locator('[data-market="yandex"]').inner_text()
                        if i==5:
                            for market in ('wildberries','ozon','yandex'):
                                signals=page.locator(f'[data-market="{market}"] [data-signal]')
                                assert signals.count()==(8 if os.getenv('STOCK_HOME') else 7),(market,signals.count())
                                outcomes={s.get_attribute('data-signal'):s.get_attribute('data-result') for s in signals.all()}
                                print('SIGNALS',market,outcomes,flush=True)
                                assert set(outcomes)=={'native','agenda','shortage','batches','demand','supply','portfolio'} | ({'turnover'} if os.getenv('STOCK_HOME') else set())
                                portfolio=f'[data-market="{market}"] [data-signal="portfolio"]'
                                assert 'ABC' in page.locator(portfolio).inner_text()
                                shot('portfolio-'+market,portfolio)
                                if os.getenv('STOCK_HOME') and market=='ozon':
                                    assert '900,00' not in page.locator(portfolio).inner_text()
                                assert outcomes['agenda']==outcomes['native']=='ok',outcomes
                                assert outcomes['demand']==('hold' if market=='yandex' else 'ok'),outcomes
                                shot('signals-'+market,f'[data-market="{market}"] [data-signal="agenda"]')
                                if os.getenv('STOCK_HOME'):
                                    stock=f'[data-market="{market}"] [data-signal="shortage"]'
                                    assert 'Остатки на' in page.locator(stock).inner_text()
                                    shot('stock-'+market,stock)
                                    turn=f'[data-market="{market}"] [data-signal="turnover"]'
                                    assert ('Оборотов за период' if market!='yandex' else 'продажи в штуках') in page.locator(turn).inner_text(),page.locator(turn).inner_text()
                                    shot('turn-'+market,turn)
                                checks=page.locator(f'[data-market="{market}"] [data-check]')
                                assert checks.count()==3
                                for check in checks.all():
                                    assert check.get_attribute('data-result')=='hold',check.inner_text()
                                shot('needs-'+market,f'[data-market="{market}"] [data-check="delivery"]')
                                draft=page.locator(f'[data-market="{market}"] details[aria-label="Обращение по расходам"]')
                                draft.locator('summary').click()
                                draft.get_by_label('Статья обращения').select_option('delivery')
                                content=draft.locator('textarea').input_value()
                                assert 'Источники для проверки:' in content and 'тарифы' in content
                                assert ('несопоставимы' in content if market=='yandex' else 'Изменение:' in content)
                                shot('support-'+market,f'[data-market="{market}"] details[aria-label="Обращение по расходам"]')
                                draft.locator('summary').click()
                            assert 'Экономика магазина' in page.locator('[data-market="ozon"]').inner_text()
                            assert 'Стоимость услуг ЯМ' in page.locator('[data-market="yandex"]').inner_text()
                        page.screenshot(path=out/f'economy-{i+1}.png',full_page=True)
                    for k,label in [('full','Подробный PDF'),('brief','Краткий PDF')]:
                        page.get_by_text(label,exact=True).click()
                        page.pdf(path=out/'pdf'/('economy-'+k+'.pdf'),prefer_css_page_size=True,print_background=True)
                        page.evaluate("dispatchEvent(new Event('afterprint'))")
                    print('PASS eight deep tabs and PDF',flush=True)
                    tab(7)
                shot('profile',sel)
                area.get_by_label('Свободно на заказ').fill('500')
                assert 'Не хватает 100,00' in area.inner_text()
                area.get_by_text('Сохранить в аккаунте',exact=True).click()
                area.get_by_text('Сохранено в аккаунте · версия 1').wait_for()
                shot('account-budget',sel)
                original=page
                page=browser.new_context(viewport=dict(width=1360,height=920),service_workers='block').new_page()
                page.route('**/*',bridge)
                login()
                page.goto(host+'/dashboard')
                second=page.locator(sel)
                if os.getenv('STOCK_HOME'):
                    tab(3)
                    shared=page.locator('[data-shared-buy]')
                    shared.wait_for(timeout=10000)
                    shared.locator('input').first.fill('300')
                    surplus=shared.locator('[data-buy-market="ozon"][data-buy-sku="42"]')
                    assert 'Не закупать' in surplus.inner_text() and not surplus.locator('input').count(),surplus.inner_text()
                    assert 'запас на 186 дн.' in surplus.inner_text()
                    ymrow=shared.locator('[data-buy-market="yandex"][data-buy-sku="test-sku"]')
                    assert ymrow.locator('input').nth(1).input_value()=='4,00',ymrow.inner_text()
                    assert '2026-05-01 — 2026-05-29' in ymrow.inner_text(),ymrow.inner_text()
                    shared.screenshot(path=out/'journey-auto209.png')
                    for m,sku,values in [('wildberries','321',['100','25','1']),('ozon','43',['80','20','2']),('yandex','test-sku',['40','9','1'])]:
                        row=shared.locator(f'[data-buy-market="{m}"][data-buy-sku="{sku}"]')
                        if m=='ozon':
                            assert row.locator('input').first.input_value()=='90,00',row.inner_text()
                            assert 'Продано: 2' in row.inner_text() and 'свободно: 12' in surplus.inner_text(),row.inner_text()
                        for k,val in enumerate(values):
                            row.locator('input').nth(k).fill(val)
                        row.get_by_role('checkbox').check()
                    summary=shared.locator('[data-buy-result]')
                    assert all(s in summary.inner_text() for s in ['300,00','74,00','34,00']),shared.inner_text()
                    assert 'Без даты' in shared.locator('[data-calendar210]').inner_text()
                    shared.screenshot(path=out/'journey-budget210.png')
                    shared.locator('input').first.fill('0')
                    assert '74,00' not in summary.inner_text() and 'Закупка 0,00' in summary.inner_text()
                    shared.locator('input').first.fill('300')
                    row.locator('input').nth(1).fill('')
                    assert not row.get_by_role('checkbox').is_checked()
                    assert '65,00' in summary.inner_text() and '74,00' not in summary.inner_text()
                    print('PASS common purchase budget',flush=True)
                    tab(5)
                    capital='[data-market="ozon"] [data-signal="portfolio"]'
                    page.locator(capital).wait_for()
                    shot('portfolio-ozon',capital)
                    assert '900,00' in page.locator(capital).inner_text(),page.locator(capital).inner_text()
                    sale=page.locator(capital+' [data-clearance]')
                    sale.locator('summary').first.click()
                    for i,value in enumerate(['150','140','90','10','10','180']):
                        sale.locator('input').nth(i).fill(value)
                    assert '130,01' in sale.inner_text() and '+90,00' in sale.inner_text(),sale.inner_text()
                    shot('clearance-ozon',capital+' [data-clearance]')
                    assert '900,00' in sale.locator('[data-first-stock]').inner_text(timeout=4000)
                    invest=sale.locator('[data-reinvest]')
                    invest.locator('summary').click()
                    for i,value in enumerate(['800','300','200','350','80','15','5']):
                        invest.locator('input').nth(i).fill(value)
                    assert all(v in invest.inner_text() for v in ['300,00','3 шт.','240,00','60,00','+45,00']),invest.inner_text()
                    shot('reinvest-ozon',capital+' [data-reinvest]')
                    invest.locator('input').nth(3).fill('0')
                    assert '+45,00' not in invest.inner_text() and 'Доступно из распродажи: 0,00' in invest.inner_text()
                    invest.locator('input').nth(1).fill('700')
                    assert 'не хватает 100,00' in invest.inner_text()
                    invest.locator('summary').click()
                    sale.locator('input').nth(1).fill('130')
                    assert 'Результат одинаковый' in sale.inner_text()
                    sale.locator('input').nth(5).fill('')
                    assert '130,01' not in sale.inner_text()
                    for shop in ('wildberries','ozon','yandex'):
                        section=f'[data-market="{shop}"] [data-profit-matrix]'
                        page.locator(section).wait_for()
                        if shop=='yandex':
                            assert '4,00' in page.locator(section).inner_text(),page.locator(section).inner_text()
                        shot('matrix-'+shop,section)
                tab(7)
                second.get_by_text('Профиль магазина ·',exact=False).click()
                second.get_by_text('Загружено из аккаунта · версия 1').wait_for()
                assert second.get_by_label('Цена закупки').input_value()=='95'
                if os.getenv('DEEP_HOME'):
                    for field,value in [('321 price','200'),('321 pack','2'),('321 unit','пара'),('test-sku price','8'),('test-sku qty','1')]:
                        assert page.get_by_label(field,exact=True).input_value()==value,field
                    shot('memory-second','[data-market="wildberries"]')
                    tab(0)
                    for market,expected in [('wildberries','Прибыль пока не рассчитана'),('yandex','4,00'),('ozon','7,00')]:
                        line=page.locator(f'[data-market="{market}"] [aria-label="Расчёт собственника"]')
                        assert expected in line.locator('h3').inner_text(),line.inner_text()
                        if market=='wildberries':
                            assert '818,25' not in line.inner_text() and 'удержаний' in line.inner_text()
                            assert 'разница −53,00' in page.locator('[data-market="wildberries"]').inner_text()
                        if market=='ozon':
                            assert 'Нет контрольной строки' in page.locator('[data-market="ozon"]').inner_text()
                        if market=='yandex':
                            assert 'Прибыль собственника' in line.inner_text()
                        shot('owner-'+market,f'[data-market="{market}"] [aria-label="Расчёт собственника"]')
                        shot('audit-'+market,f'[data-market="{market}"]')
                    tab(7)
                    print('PASS owner totals after login',flush=True)
                assert second.get_by_label('42 Сейчас').input_value()=='90'
                assert 'видимым строкам: 7,00' in second.inner_text()
                second.get_by_label('Нужно единиц').fill('5')
                second.get_by_label('Свободно на заказ').fill('700')
                assert 'Останется 100,00' in second.inner_text()
                shot('account-second',sel)
                second.get_by_text('Сохранить в аккаунте',exact=True).click()
                second.get_by_text('Сохранено в аккаунте · версия 2').wait_for()
                page.close()
                page=original
                area.get_by_text('Сохранить в аккаунте',exact=True).click()
                area.get_by_text('Не удалось синхронизировать',exact=False).wait_for()
                print('PASS second browser and stale update',flush=True)
                page.goto(host+'/dashboard/stores/ozon/import')
                upload([month('10','31',-22),month('11','30',-19)],'')
                page.goto(host+'/dashboard')
                tab(7)
                area.get_by_text('Профиль магазина ·',exact=False).click()
                assert area.get_by_label('Расходы периода').input_value()==''
                assert area.get_by_label('Цена закупки').input_value()=='95'
                assert '24,00' in area.inner_text()
                area.get_by_text('Загружено из аккаунта · версия 2').wait_for()
                assert 'Прибыль пока не рассчитана' in area.inner_text()
                assert '24,00' in area.inner_text()
                shot('owner-new-period',sel)
                print('PASS no registry, no supplements, three markets, profile and next upload')
                page.goto(host+'/dashboard/stores/wildberries/import')
                upload(overlap+rounds('wildberries')[1][0][2:],'')
                page.goto(host+'/dashboard')
                tab(4)
                assert 'расход снизился на 12,00' in page.locator('[data-market="wildberries"]').inner_text()
                assert 'Изменение расхода −12,00' in page.locator('[data-market="wildberries"]').inner_text()
                page.screenshot(path=out/'economy-followup.png',full_page=True)
                print('PASS expense follow-up')
                tab(0)
                assert '818,25' not in page.locator('[data-market="wildberries"]').inner_text()
                print('PASS WB period change',flush=True)
                if os.getenv('CALENDAR210'):
                    from test_planning210 import scenario
                    calendar_path=d/'calendar210.sqlite'
                    scenario(calendar_path,calendar_users['seller'])
                    settings.native_finance_history_path=str(calendar_path)
                    page.goto(host+'/dashboard')
                    tab(3)
                    shared=page.locator('[data-shared-buy]')
                    shared.locator('input').first.fill('300')
                    for m in ['wildberries','ozon','yandex']:
                        r=shared.locator(f'[data-buy-market="{m}"]')
                        for k,val in enumerate(['100','20','1']):
                            r.locator('input').nth(k).fill(val)
                        r.get_by_role('checkbox').check()
                    cal=shared.locator('[data-calendar210]')
                    info=cal.inner_text()
                    assert info.index('26.10.2026')<info.index('27.10.2026')<info.index('28.10.2026'),info
                    assert info.count('31.10.2026')==3,info
                    page.get_by_text('Итоги закупок · Ozon',exact=False).first.click()
                    assert '−3,00' in page.locator('#owner-pulse').inner_text()
                    shot('calendar210','[data-calendar210]')
                    print('PASS dated calendar and batch results',flush=True)
                    if os.getenv('SHORTAGE211'):
                        from test_risk211 import sample
                        test_path=d/'shortage211.sqlite'
                        sample(test_path,calendar_users['seller'])
                        settings.native_finance_history_path=str(test_path)
                        page.goto(host+'/dashboard')
                        tab(3)
                        shared=page.locator('[data-shared-buy]')
                        budget=shared.locator('input').first
                        budget.fill('130')
                        alert=shared.locator('[data-shortage211]')
                        msg=alert.inner_text()
                        assert all(s in msg for s in ('24.10.2026','5 шт.','100,00','+50,00','Выбрано: Ускорить','эффекта 70,00')),msg
                        budget.fill('120')
                        assert 'Выбрано: Ускорить' in alert.inner_text() and 'останется 90,00' in alert.inner_text(),alert.inner_text()
                        shot('fast212','[data-shortage211]')
                        from test_route212 import transfer
                        transfer(test_path,calendar_users['seller'])
                        page.goto(host+'/dashboard')
                        tab(3)
                        budget.fill('120')
                        msg=alert.inner_text()
                        assert all(s in msg for s in ('Выбрано: Переместить','Север','+58,00','эффекта 78,00','останется 10,00')),msg
                        shot('move212','[data-shortage211]')
                        budget.fill('9')
                        assert 'Ожидать' in alert.inner_text() and 'Выбрано:' not in alert.inner_text()
                        shot('wait212','[data-shortage211]')
                        print('PASS 212 fast move wait',flush=True)
                        from test_learning213 import seed_history
                        seed_history(test_path,calendar_users['seller'])
                        page.goto(host+'/dashboard')
                        tab(3)
                        budget.fill('120')
                        msg=alert.inner_text()
                        assert all(s in msg for s in ('Выбрано: Ускорить','+29,00','до поправки по истории: 58,00')),msg
                        history=page.locator('[data-learn213]:has([data-total214])').inner_text()
                        assert all(s in history for s in ('0 из 3','29,00','24,00','3,00','2,00')),history
                        shot('learn213','[data-learn213]:has([data-total214])')
                        shot('choice213','[data-shortage211]')
                        print('PASS 213',flush=True)
                        assert '87,00' in page.locator('[data-total214]').first.inner_text()
                        assert 'низкая точность' in alert.inner_text()
                        alert.locator('[data-save214]').first.click()
                        page.goto(host+'/dashboard')
                        tab(3)
                        assert '50,00' in alert.locator('[data-saved214]').first.inner_text()
                        assert 'продано 7 шт.' in page.locator('[data-check214]').first.inner_text()
                        budget.fill('120')
                        shot('learn214','[data-total214]')
                        shot('plan214','[data-shortage211]')
                        print('PASS 214',flush=True)
                        from test_signals201 import month as month215
                        journal=page.locator('[data-journal215]').filter(has_text='партия pending')
                        assert '50,00' in journal.inner_text()
                        logout()
                        login()
                        upload([month215('10','31',-22),month215('11','30',-19)],
                               '2026-10-01/2026-10-31,2026-11-01/2026-11-30')
                        page.goto(host+'/dashboard')
                        tab(3)
                        text215=journal.inner_text()
                        assert all(word in text215 for word in ('50,00','Эффект не подтверждён','строка')),text215
                        assert page.locator('[data-entry215]').count()==1
                        shot('journal215','[data-journal215]:has([data-entry215])')
                        logout()
                        login('other')
                        page.goto(host+'/dashboard')
                        page.locator('body').wait_for()
                        assert not page.locator('[data-entry215]').count()
                        print('PASS 215',flush=True)
                        from test_receipt216 import seed216
                        logout()
                        db216=d/'receipt216.sqlite'
                        seed216(db216,calendar_users['seller'])
                        settings.native_finance_history_path=str(db216)
                        login()
                        page.goto(host+'/dashboard')
                        tab(3)
                        receipts=page.locator('[data-receipt216]')
                        receipts.first.wait_for()
                        assert receipts.count()==3
                        proof216=' '.join(receipts.all_inner_texts())
                        assert all(s in proof216 for s in ('принято 4 шт.', 'строка 2', 'акт фактической', 'вторичной приёмки')),proof216
                        shot('receipt216','[data-journal215]:has([data-receipt216])')
                        print('PASS 216',flush=True)
                        import base64
                        from hashlib import sha256
                        from test_recovery217 import setup217
                        db217=d/'synthetic217.sqlite'
                        raw217,receive217,key217,_,_=setup217(db217,calendar_users['seller'])
                        settings.native_finance_history_path=str(db217)
                        def local217(source,scope,sku,batch,files):
                            assert source['frame'].url==host+'/dashboard'
                            assert scope==sha256(('cost-v1:'+key217).encode()).hexdigest()
                            assert (sku,batch)==('321','7215')
                            return receive217([base64.b64decode(f,validate=True) for f in files])
                        page.expose_binding('intake217',local217)
                        page.goto(host+'/dashboard')
                        tab(3)
                        upload217=page.locator('[data-receipt216] input[type=file]').first
                        def file217(data):
                            return dict(name='statement.xlsx',mimeType='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer=data)
                        upload217.set_input_files([file217(raw217),file217(raw217)])
                        card=page.locator('[data-recovery217]')
                        body217=card.inner_text()
                        assert all(x in body217 for x in ('376,65','125,00','126,10','80,00')),body217
                        card.locator('summary').click()
                        draft217=card.locator('[data-draft217]').inner_text()
                        assert '7215' in draft217 and '126,10' not in draft217
                        shot('recovery217','[data-receipt216]')
                        upload217.set_input_files(file217(b'unknown'))
                        page.get_by_text('Документы расходятся',exact=False).first.wait_for()
                        assert card.count()==0
                        upload217.set_input_files(file217(raw217))
                        card.wait_for()
                        logout()
                        login()
                        page.goto(host+'/dashboard')
                        tab(3)
                        assert card.inner_text()==body217
                        print('PASS 217',flush=True)
                        import test_losses218 as loss218
                        db218=d/'losses218.sqlite'
                        for mark,docs in [('ozon',loss218.ozon()),('wildberries',loss218.wb()),('yandex',loss218.ym())]:
                            loss218.seed218(db218,calendar_users['seller'],mark,docs,mark=='ozon')
                        settings.native_finance_history_path=str(db218)
                        page.goto(host+'/dashboard')
                        tab(4)
                        checks=page.locator('[data-losses218]')
                        msg=checks.inner_text()
                        assert all(t in msg for t in ['4,80','Ozon','WB','компенсация расходов покупателя']),msg
                        shot('losses218','[data-losses218]')
                        checks.get_by_text('К проверке поставок').first.click()
                        assert '4,80' in page.locator('[data-recovery217]').first.inner_text()
                        shot('case218','[data-recovery217]')
                        print('PASS 218',flush=True)
                        import test_returns219 as returns219
                        db219=d/'returns219.sqlite'
                        returns219.seed219(db219,calendar_users['seller'])
                        settings.native_finance_history_path=str(db219)
                        page.goto(host+'/dashboard')
                        tab(4)
                        card219=page.locator('[data-returns219]')
                        text219=card219.inner_text()
                        assert all(s in text219 for s in ('85,10','52,35','34,95','200,25','Ozon','Яндекс Маркет','По товару закрыто')),text219
                        assert card219.locator('details').count()==4
                        shot('returns219','[data-returns219]')
                        card219.locator('details').filter(has_text='Ozon').locator('summary').click()
                        card219.locator('details').filter(has_text='Яндекс Маркет').locator('summary').click()
                        assert '400,25' in card219.inner_text() and '2,35' in card219.inner_text()
                        shot('review219','[data-returns219]')
                        print('PASS 219',flush=True)
                        from test_reconcile220 import seed220
                        db220=d/'auto220.sqlite'
                        seed220(db220,calendar_users['seller'])
                        settings.native_finance_history_path=str(db220)
                        page.goto(host+'/dashboard')
                        tab(4)
                        card220=page.locator('[data-returns219]')
                        for summary in card220.locator('details:not([open]) > summary').all()[::-1]:
                            summary.click()
                        text220=card220.inner_text()
                        assert text220.count('По товару закрыто')==2 and '85,10' not in text220,text220
                        assert 'Яндекс Маркет' in text220 and '400,25' in text220,text220
                        shot('auto220','[data-returns219]')
                        print('PASS 220',flush=True)
                        from test_ledger221 import seed221
                        db221=d/'native221.sqlite'
                        seed221(db221,calendar_users['seller'])
                        settings.native_finance_history_path=str(db221)
                        page.goto(host+'/dashboard')
                        tab(4)
                        card221=page.locator('[data-returns219]')
                        for summary in card221.locator('summary').all():
                            if summary.get_attribute('aria-expanded')!='true' and not summary.locator('..').evaluate('node=>node.open'):
                                summary.click()
                        text221=card221.inner_text()
                        assert 'По товару закрыто' not in text221 and 'готов к получению' in text221,text221
                        assert 'Нужна сверка' in text221 and 'Черновик для поддержки' in text221,text221
                        assert text221.count('финансовый отчёт — 1 шт., дополнительный отчёт — 2 шт.')==2,text221
                        assert 'Яндекс Маркет' in text221 and '85,10' not in text221,text221
                        shot('native221','[data-returns219]')
                        print('PASS 221',flush=True)
                        from test_prevent222 import seed222
                        db222=d/'prevent222.sqlite'
                        seed222(db222,calendar_users['seller'])
                        settings.native_finance_history_path=str(db222)
                        page.goto(host+'/dashboard')
                        tab(4)
                        text222=page.locator('[data-prevent222]').inner_text()
                        assert 'Не подошёл размер · случаев: 2' in text222 and 'акте приёмки' in text222,text222
                        assert all(v in text222 for v in ('157,45','7,45','11,05','5,00%','2,50%','Не подошёл размер','Яндекс Маркет','товар стал убыточным')),text222
                        shot('prevent222','[data-prevent222]')
                        print('PASS 222',flush=True)
                        from test_follow223 import seed223
                        db223=d/'follow223.sqlite'
                        seed223(db223,calendar_users['seller'])
                        settings.native_finance_history_path=str(db223)
                        page.goto(host+'/dashboard')
                        tab(4)
                        text223=page.locator('[data-prevent222]').inner_text()
                        assert all(s in text223 for s in ('6,67%','10,00%','Т-01','33,33%','Яндекс Маркет')),text223
                        delta223=page.locator('[data-effect223]').inner_text()
                        assert all(s in delta223 for s in ('20,00','15,00','25,00','19,99')),delta223
                        shot('follow223','[data-prevent222]')
                        print('PASS 223',flush=True)
                        from test_quality224 import seed224
                        db224=d/'quality224.sqlite'
                        seed224(db224,calendar_users['seller'])
                        settings.native_finance_history_path=str(db224)
                        page.goto(host+'/dashboard')
                        tab(4)
                        text224=page.locator('[data-quality224]').inner_text()
                        assert all(s in text224 for s in ('Т-00','Т-01','8,00%','4,00%','350,00','250,00','200,00','Переупаковка','Смена поставщика')),text224
                        assert page.locator('[data-prevent222]').inner_text().count('Для оценки качества нужны')==2
                        shot('quality224','[data-quality224]')
                        print('PASS 224',flush=True)
                        from test_procurement225 import seed225
                        db225=d/'procurement225.sqlite'
                        seed225(db225,calendar_users['seller'])
                        settings.native_finance_history_path=str(db225)
                        page.goto(host+'/dashboard')
                        tab(3)
                        cards225=page.locator('[data-purchase225]')
                        assert cards225.count()==3
                        wb225=cards225.filter(has_text='SKU 321').inner_text().replace('\u00a0',' ').replace('\u202f',' ')
                        assert all(s in wb225 for s in ('2 410,00','90,00','88,00','12,00%','117,00','140,00','Бета','Гамма')),wb225
                        assert '0,01' in cards225.filter(has_text='Ozon').inner_text()
                        assert 'подтвердите ожидаемый брак' in cards225.filter(has_text='Яндекс Маркет').inner_text()
                        shot('procurement225','[data-purchase225]')
                        print('PASS 225',flush=True)
                        from test_buy226 import seed226
                        from tasks.native_finance.xlsx import read_xlsx as verify_order226
                        db226=d/'buyer226.sqlite'
                        seed226(db226,calendar_users['seller'])
                        settings.native_finance_history_path=str(db226)
                        page.goto(host+'/dashboard')
                        tab(3)
                        cards226=page.locator('[data-purchase225]')
                        wb226=cards226.filter(has_text='SKU 321')
                        assert '2 370,00' in ' '.join(wb226.inner_text().split()),wb226.inner_text()
                        assert '1 940,00' in ' '.join(cards226.filter(has_text='Ozon').inner_text().split())
                        assert cards226.filter(has_text='Яндекс Маркет').locator('a').count()==0
                        assert wb226.locator('a').count()==2
                        for name226,article226 in [('Бета','0002'),('Гамма','0003')]:
                            with page.expect_download() as result226:
                                wb226.locator('a').filter(has_text=name226).click()
                            file226=result226.value.path()
                            sheet226,=verify_order226(file226.read_bytes())
                            assert any(cells.get(1)==article226 and cells.get(4)==10 for _,cells in sheet226.rows)
                        shot('prices226','[data-purchase225]')
                        print('PASS 226',flush=True)
                        from test_center227 import seed227
                        db227=d/'center227.sqlite'
                        seed227(db227,calendar_users['seller'])
                        settings.native_finance_history_path=str(db227)
                        page.goto(host+'/dashboard')
                        tab(3)
                        center227=page.locator('[data-center227]')
                        text227=' '.join(center227.inner_text().split())
                        assert all(t in text227 for t in ('2 920,00','80,00','2 330,00','0002','0004','0007','WB','Ozon','Яндекс Маркет')),text227
                        assert page.locator('[data-purchase225]').count()==0
                        assert not page.get_by_text('Один бюджет на все магазины',exact=True).count()
                        assert center227.locator('a').count()==2
                        for supplier227,expected227 in [('Бета',{'0002':20,'0004':5}),('Гамма',{'0007':10})]:
                            with page.expect_download() as draft227:
                                center227.locator('a').filter(has_text=supplier227).click()
                            sheet227,=verify_order226(draft227.value.path().read_bytes())
                            assert {c[1]:c[4] for n,c in sheet227.rows if n>3 and 4 in c}==expected227
                        shot('center227','[data-center227]')
                        print('PASS 227',flush=True)
                        editor=page.locator('[data-manage228]')
                        editor.locator('summary').first.click()
                        editor.locator('select').first.select_option('0004')
                        assert editor.locator('a').count()==0 and 'Подтвердите' in editor.inner_text(),editor.inner_text()
                        editor.get_by_text('Вернуть исходные условия').click()
                        editor.get_by_label('Бюджет, ₽').fill('2899,99')
                        editor.get_by_label('0002 от 20 шт. · ₽').fill('89,99')
                        assert editor.locator('a').count()==2 and '2 629,80' in ' '.join(editor.inner_text().split()),editor.inner_text()
                        with page.expect_download() as updated:
                            editor.locator('a').filter(has_text='Бета').click()
                        sheet,=verify_order226(updated.value.path().read_bytes())
                        assert any(c.get(1)=='0002' and str(c[5])=='89.99' for _,c in sheet.rows),sheet.rows
                        editor.get_by_text('Записать в историю · Бета').click()
                        editor.get_by_text('Записать в историю · Бета').click()
                        journal=editor.locator('[data-history228]')
                        journal.locator(':scope > summary').click()
                        editor.get_by_label('Бюджет, ₽').fill('1300')
                        editor.get_by_label('Гамма',exact=True).uncheck()
                        assert 'покрыто 10 из 20' in editor.inner_text(),editor.inner_text()
                        shot('partial228','[data-center227]')
                        editor.get_by_label('Гамма',exact=True).check()
                        editor.get_by_label('Бюджет, ₽').fill('2899,99')
                        journal.locator('[name=date]').fill('2024-01-01')
                        journal.locator('[name=due]').fill('2024-01-08')
                        journal.locator('[name=received0]').fill('2')
                        journal.locator('[name=paid]').fill('500')
                        journal.get_by_text('Подтвердить заказ').click()
                        assert 'Получено частично' in journal.inner_text()
                        shot('terms228','[data-manage228]')
                        page.reload()
                        tab(3)
                        journal.locator(':scope > summary').click()
                        assert 'цикл · 1' in journal.inner_text() and 'Получено частично' in journal.inner_text()
                        assert editor.get_by_label('Бюджет, ₽').input_value()=='2899,99'
                        shot('history228','[data-center227]')
                        def check229(*amounts):
                            text=' '.join(editor.inner_text().split())
                            assert all(a in text for a in amounts),text
                        check229('1 459,80','940,19','Принято годных: 2 · в пути: 18')
                        check229('Просрочка')
                        assert not editor.locator('a').filter(has_text='Бета').count()
                        documents=journal.locator('[data-docs230]')
                        documents.get_by_label('Номер заказа').fill('Z-1')
                        def fixture230(kind,num,qty,price,amount,ref='Z-1'):
                            rows=[[kind+' №',num],['Поставщик','Бета'],['Заказ',ref],
                                  ['Артикул','Ед.','Количество','Цена','Сумма'],['0002','шт.',qty,price,amount],['Итого',amount]]
                            return dict(name=num+'.xlsx',mimeType='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer=book(rows))
                        invoice230=fixture230('Счёт','001',20,95,1900)
                        note230=fixture230('Накладная','002',18,89.99,1619.82)
                        def load230(files):
                            documents.locator('input[type=file]').set_input_files(files)
                            documents.locator('[role=status],[role=alert]').first.wait_for(timeout=5000)
                            assert not documents.locator('[role=alert]').count(),documents.inner_text()
                        load230([invoice230,note230])
                        load230([note230,invoice230])
                        check229('100,20','1 619,82','Строка 5')
                        assert journal.locator('[name=received0]').input_value()=='2'
                        documents.get_by_text('Подставить количество из накладной').click()
                        assert journal.locator('[name=received0]').input_value()=='18'
                        check229('Принято годных: 2 · в пути: 18')
                        journal.locator('[name=bad0]').fill('1')
                        journal.locator('[name=closed]').fill('2024-01-10')
                        journal.get_by_role('button',name='Сохранить приёмку',exact=True).click()
                        check229('недостача: 2 · брак: 1 · к сверке: 269,97','Принято годных: 17 · в пути: 0')
                        check229('Закрыт с просрочкой: 2 дн.', 'годных от заказа: 85%')
                        shot('receipt229','[data-history228]')
                        editor.get_by_label('Бюджет, ₽').fill('1300')
                        check229('сверх бюджета 659,80')
                        assert editor.locator('a').count()==0
                        shot('limit229','[data-center227]')
                        print('PASS 228',flush=True)
                        print('PASS 229',flush=True)
                        documents.locator('summary').click()
                        shot('claim230','[data-docs230]')
                        documents.locator('[name=refund]').fill('89,99')
                        documents.locator('[name=r0]').fill('1')
                        documents.get_by_text('Учесть возмещение').click()
                        check229('возмещено 179,98','осталось 89,99','Принято годных: 18 · в пути: 0')
                        shot('recovery230','[data-docs230]')
                        documents.locator('input[type=file]').set_input_files(fixture230('Счёт','003',20,95,1900,'Z-2'))
                        documents.locator('[role=alert]').wait_for(timeout=5000)
                        assert '100,20' not in documents.inner_text()
                        page.reload()
                        tab(3)
                        journal.locator(':scope > summary').click()
                        check229('возмещено 179,98','осталось 89,99','100,20')
                        print('PASS 230',flush=True)
                        check229('103,88','1 869,81','годных с заменами 18 из 20')
                        editor.get_by_label('Бюджет, ₽').fill('2559,80')
                        editor.locator('summary').first.click()
                        editor.get_by_label('0002 от 20 шт. · ₽').fill('92')
                        editor.locator('summary').first.click()
                        editor.locator('[data-ask231] summary').click()
                        check229('40,20','53,00','70,00')
                        shot('cost231','[data-suppliers231]')
                        editor.get_by_label('Срок, дней').fill('8')
                        assert not editor.locator('a').count()
                        editor.get_by_label('Срок, дней').fill('')
                        layout=documents.locator('[data-layout231]')
                        custom=dict(invoice230,buffer=book([['Счёт №','001'],['Поставщик','Бета'],['Заказ','Z-1'],
                            ['Код позиции','Объём','Мера','Тариф','Начислено'],['0002',20,'шт.',95,1900],['Итого',1900]]))
                        documents.locator('input[type=file]').set_input_files([custom,note230])
                        layout.wait_for(timeout=5000)
                        for idx,col in enumerate([0,2,1,3,4]):
                            layout.locator('select').nth(idx).select_option(str(col))
                        shot('layout231','[data-docs230]')
                        layout.locator('button').click()
                        assert not layout.count(),documents.inner_text()
                        page.reload()
                        tab(3)
                        journal.locator(':scope > summary').click()
                        load230([custom,note230])
                        check229('100,20','103,88','возмещено 179,98')
                        assert not layout.count()
                        print('PASS 231',flush=True)
                        check229('циклов: 1','мало данных')
                        page.evaluate("""() => {
                          const key=Object.keys(localStorage).find(k=>k.startsWith('orders228:')&&k.endsWith(':Учебный цикл'))
                          const prefix=key.slice(0,key.lastIndexOf(':')+1)
                          const template=JSON.parse(localStorage.getItem(key))[0].order.lines[0]
                          for(let i=0;i<3;i++){
                            const price=5600+200*i,goods=10*price
                            const line={...template,supplier:'Гамма',product:'Модель L',article:'0007',qty:10,good:10,packing:2000,price,goods,minimum:1}
                            const date='2025-01-0'+(1+3*i)
                            const row={order:{name:'Гамма',lines:[line],goods,packing:2000,shipping:5000},date,received:[10],bad:[0],
                              due:date,closed:date,paid:goods+7000,reference:'G-'+i,decision:{expected:goods+7000,baseline:goods+7500,qty:[10]}}
                            localStorage.setItem(prefix+'past'+i,JSON.stringify([row]))
                          }
                          localStorage.setItem('orders228:another:past','invalid')
                        }""")
                        page.reload()
                        tab(3)
                        editor.get_by_label('Бюджет, ₽').fill('3000')
                        editor.locator('[data-effect232] summary').click()
                        check229('циклов: 4','закрытых заказов: 4','1 040,20','62,00','20,00','разница с резервным предложением 5,00')
                        shot('strategy232','[data-strategy232]')
                        editor.get_by_label('Срок, дней').fill('1')
                        assert editor.locator('a').filter(has_text='Гамма').count()==1,editor.inner_text()
                        print('PASS 232',flush=True)
                        editor.locator('[data-finance233] input[type=checkbox]').check()
                        assert not editor.locator('a').count()
                        for k,v in dict(days=30,rate='36,5',daily='0,10',reserve=100,bills=200,billDay=5,receipts=200,receiptDay=5,delay=20,fee=1,slack=4).items():
                            editor.locator('[name='+k+'233]').fill(str(v))
                        check229('740,20','779,90','20,10','30,00','15,20','40,20','Полная отсрочка')
                        assert editor.locator('a').count()==1
                        shot('finance233','[data-result233]')
                        editor.locator('[data-finance233] summary').click()
                        editor.locator('[name=bills233]').fill('1000')
                        check229('не хватает 59,80')
                        assert not editor.locator('a').count()
                        shot('gap233','[data-result233]')
                        editor.locator('[name=receiptDay233]').fill('4')
                        check229('140,20')
                        assert not editor.locator('a').count()
                        page.reload()
                        tab(3)
                        check229('140,20')
                        editor.locator('[data-finance233] input[type=checkbox]').uncheck()
                        assert editor.locator('a').count()==1
                        editor.locator('[data-finance233] input[type=checkbox]').check()
                        editor.locator('[data-finance233] summary').click()
                        editor.locator('[name=bills233]').fill('200')
                        editor.locator('[name=receiptDay233]').fill('5')
                        check229('Разница с предоплатой: 6,63')
                        editor.get_by_text('Записать в историю · Гамма').click()
                        journal.locator(':scope > summary').click()
                        journal.get_by_role('button',name='Подтвердить заказ',exact=True).click()
                        page.reload()
                        tab(3)
                        check229('резерв хранения 30,00','Свободно до прочих платежей: 340,20','Безопасный лимит: 40,20')
                        assert not editor.locator('a').count()
                        shot('reserved233','[data-balance229]')
                        print('PASS 233',flush=True)
                        from datetime import date
                        def iso234(n):
                            return (date.today()+timedelta(days=n)).isoformat()
                        def calendar234(files):
                            calinput.locator('input[type=file]').set_input_files(files)
                            page.wait_for_function("()=>!document.querySelector('[data-input234] fieldset').disabled")
                        calinput=editor.locator('[data-input234]')
                        calinput.locator('input[type=checkbox]').first.check()
                        calinput.locator('[name=opening]').fill('2600')
                        calinput.locator('[name=floor]').fill('100')
                        calinput.locator('input[type=checkbox]').last.check()
                        def pay234(m,store,amt=100):
                            return dict(name=m+'.xlsx',mimeType='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer=book([
                                ['Площадка','ID магазина','ID выплаты','Дата выплаты','К перечислению','Статус'],
                                [m,store,'001',iso234(1),amt,'Подтверждено']]))
                        payments=[pay234('WB','7100'),pay234('Ozon','7100'),pay234('Яндекс Маркет','910703')]
                        calendar234(payments+[payments[0]])
                        calinput.get_by_text('Добавить прочий платёж').click()
                        calinput.get_by_label('Назначение').fill('Аренда')
                        calinput.get_by_label('Дата',exact=True).fill(iso234(2))
                        calinput.get_by_label('Сумма',exact=True).fill('800')
                        check229('В расчёте выплат: 3','относительно резерва')
                        calinput.get_by_label('Сумма',exact=True).fill('600')
                        check229('40,20','140,20')
                        shot('calendar234','[data-calendar234]')
                        calinput.get_by_label('Дата',exact=True).fill(iso234(1))
                        check229('259,80','Аренда')
                        shot('deficit234','[data-calendar234]')
                        calendar234([pay234('WB','other')])
                        assert not editor.locator('[data-calendar234]').count()
                        calendar234(payments)
                        page.reload()
                        tab(3)
                        check229('В расчёте выплат: 3','Аренда')
                        print('PASS 234',flush=True)
                        calinput.locator('[name=opening]').fill('3000')
                        regular=editor.locator('[data-regular235]')
                        regular.locator('button').last.click()
                        regular.locator('[name=label]').fill('Связь')
                        regular.locator('[name=sum]').fill('100')
                        director=editor.locator('[data-director235]')
                        director.locator('summary').first.click()
                        for k,v in dict(inventory235=1500,fixed235=100,tax235=50,taken235=0).items():
                            director.locator('[name='+k+']').fill(str(v))
                        check229('240,20','159,80','Без поступлений','Прибыль не подтверждена')
                        assert 'Лимит вывода:' not in director.inner_text()
                        shot('director235','[data-director235]')
                        director.locator('summary').first.click()
                        stress=director.locator('[data-stress235]')
                        stress.locator('summary').click()
                        for k,v in dict(sales=1000,logistics=500,returns=200,purchase=600,ads=300).items():
                            stress.locator('[name='+k+']').fill(str(v))
                            stress.locator('[name='+k+'Pct]').fill('10')
                        check229('Снижение результата на 260,00')
                        shot('stress235','[data-stress235]')
                        page.reload()
                        tab(3)
                        check229('240,20','159,80','Без поступлений')
                        print('PASS 235',flush=True)
                        tab(0)
                        home=page.locator('[data-home236]')
                        home.wait_for()
                        assert 'Результат недоступен' in home.inner_text() and 'Нет расчёта' in home.inner_text()
                        shot('home236','[data-home236]')
                        home.locator('summary').first.click()
                        assert '0,00 ₽' in home.inner_text() and 'Для сравнения нужны два периода' in home.inner_text()
                        shot('risk236','[data-home236]')
                        home.locator('button').first.click()
                        home.wait_for(state='detached')
                        tab(3)
                        print('PASS 236',flush=True)
                        tab(0)
                        home.wait_for()
                        assert 'общий отчётный период' in home.inner_text()
                        shot('home237','[data-home236]')
                        home.locator('summary').first.click()
                        assert '51,67' in home.inner_text() and '18,33' in home.inner_text(),home.inner_text()
                        shot('risk237','[data-home236]')
                        tab(3)
                        print('PASS 237',flush=True)
                        tab(0)
                        home.wait_for()
                        queue=home.locator('[data-investigation238]')
                        queue.locator('summary').click()
                        assert '18,33' in queue.inner_text() and 'Яндекс Маркет' in queue.inner_text()
                        assert 'строки 5' in queue.inner_text() and 'Источник:' in queue.inner_text()
                        shot('loss238','[data-home236]')
                        queue.locator('button').last.click()
                        home.wait_for(state='detached')
                        shot('detail238','#owner-pulse')
                        tab(3)
                        print('PASS 238',flush=True)
                        import sqlite3 as sq239, json as json239, hashlib as hash239
                        from contextlib import closing as close239
                        db239=d/'recovery239.sqlite'
                        key239=hash239.sha256(json239.dumps((calendar_users['seller'],'wildberries','wildberries','7100')).encode()).hexdigest()
                        before239=dict(qty=10,sales=100000,fee=10000,delivery=7000,ads=3000,other=0,refunds=0,previous=0,current=0)
                        current239=dict(before239,delivery=12000,ads=6000)
                        dates239=['2026-02-01/2026-02-07','2026-02-08/2026-02-14']
                        record239=dict(periods=dates239,metrics={},lines=[],profitBasis=[dict(sku='A239',unit='шт',net=False,pair=[before239,current239])])
                        with close239(sq239.connect(db239)) as conn239,conn239:
                            conn239.execute('CREATE TABLE trends_v1(channel TEXT, period TEXT, revision TEXT, payload TEXT, PRIMARY KEY(channel,period))')
                            conn239.execute('INSERT INTO trends_v1 VALUES(?,?,?,?)',(key239,dates239[1],'a'*64,json239.dumps(record239)))
                        settings.native_finance_history_path=str(db239)
                        page.goto(host+'/dashboard')
                        tab(0)
                        restore239=page.locator('[data-restore239]')
                        restore239.wait_for()
                        assert not restore239.locator('[data-plan239]').count()
                        tab(7)
                        page.get_by_label('A239 Ранее').fill('50')
                        page.get_by_label('A239 Сейчас').fill('50')
                        tab(0)
                        restore239.locator('summary').first.click()
                        plan239=restore239.locator('[data-plan239]')
                        plan239.wait_for()
                        assert all(v in plan239.inner_text() for v in ('220,00','50,00','30,00')),plan239.inner_text()
                        if os.getenv('MODEL500'):
                            board500=page.locator('#owner-pulse [data-board250]')
                            board500.locator('summary').first.click()
                            board500.get_by_role('button',name='План',exact=True).click()
                            for key500,n500 in [('Порог цены','price500'),('Предел рекламы','ads500')]:
                                board500.get_by_label('Тема решения').select_option(label=key500)
                                card500=board500.locator('[data-line250]').first.inner_text()
                                assert 'Сценарий' in card500,card500
                                if n500=='ads500':assert '279,99' in card500,card500
                                print(card500,flush=True)
                                shot(n500,'[data-board250]')
                            raise SystemExit(0)
                        shot('profit239','[data-home236]')
                        shot('compare239','[data-restore239]')
                        tab(7)
                        page.get_by_label('A239 Сейчас').fill('')
                        tab(0)
                        plan239.wait_for(state='detached')
                        print('PASS 239',flush=True)
                        tab(7)
                        page.get_by_label('A239 Сейчас').fill('50')
                        tab(0)
                        restore239.locator('summary').first.click()
                        guard240=page.locator('[data-guard240]')
                        guard240.locator('table').wait_for()
                        assert all(v in guard240.inner_text() for v in ('44,01','80,01','108,89')),guard240.inner_text()
                        shot('risk240','[data-restore239]')
                        guard240.locator('summary').click()
                        guard240.get_by_role('button',name='Цена за единицу',exact=False).click()
                        check240=page.locator('[data-follow240]')
                        check240.wait_for()
                        assert 'Цель совпала' not in check240.inner_text()
                        fact240=dict(current239,qty=7,sales=76223,fee=7622,delivery=8400)
                        dates240=[dates239[1],'2026-02-15/2026-02-21']
                        record240=dict(periods=dates240,metrics={},lines=[],profitBasis=[dict(sku='A239',unit='шт',net=False,pair=[current239,fact240])])
                        with close239(sq239.connect(db239)) as conn240,conn240:
                            conn240.execute('INSERT INTO trends_v1 VALUES(?,?,?,?)',(key239,dates240[1],'b'*64,json239.dumps(record240)))
                        page.reload()
                        tab(7)
                        for label240 in ('Ранее','Сейчас'):
                            page.get_by_label('A239 '+label240).fill('50')
                        tab(0)
                        restore239.locator('summary').first.click()
                        check240.wait_for()
                        assert '27,99' in check240.inner_text() and 'не достигнут' in check240.inner_text(),check240.inner_text()
                        shot('follow240','[data-restore239]')
                        print('PASS 240',flush=True)
                        import csv as csv250
                        board250=page.locator('[data-board250]')
                        board250.locator('summary').first.click()
                        review250=page.locator('[data-review250]')
                        review250.wait_for()
                        review250.get_by_label('Цель по прибыли').fill('500')
                        review250.get_by_role('button',name='Сохранить периоды в историю').click()
                        review250.get_by_role('button',name='Сохранить периоды в историю').click()
                        assert 'Сверено: 1.' in review250.inner_text() and '108,00' in review250.inner_text(),review250.inner_text()
                        shot('history250','[data-board250]')
                        with page.expect_download() as event250:
                            review250.get_by_role('button',name='Выгрузить решения в CSV').click()
                        path250=out/'owner250.csv'
                        event250.value.save_as(path250)
                        with path250.open(encoding='utf-8-sig',newline='') as stream250:
                            data250=list(csv250.reader(stream250,delimiter=';'))
                        assert all(len(line)==8 for line in data250)
                        assert any(line[5]=='-27,99' and '108,00' in line[6] for line in data250),data250[:3]
                        if os.getenv('HISTORY260'):
                            search260=review250.get_by_label('Поиск по решениям')
                            search260.fill('A239')
                            assert '108,00' in review250.inner_text()
                            shot('history260','[data-board250]')
                            search260.fill('Нет такого товара')
                            assert not review250.locator('[data-line250]').count()
                            review250.get_by_text('Сбросить поиск',exact=True).click()
                            review250.get_by_label('Остальные разделы').select_option(label='Прогноз')
                            assert 'из 5' in review250.inner_text(),review250.inner_text()
                            shot('forecast260','[data-board250]')
                            if os.getenv('CYCLE440'):
                                review250.get_by_role('button',name='План',exact=True).click()
                                review250.get_by_label('Тема решения').select_option(label='Результат действий')
                                check440=review250.inner_text()
                                assert '27,99' in check440 and '108,00' in check440,check440[:1100]
                                shot('outcome440','[data-board250]')
                                review250.get_by_role('button',name='Разбор',exact=True).click()
                                review250.get_by_label('Тема решения').select_option(label='Причины снижения')
                                shot('causes440','[data-board250]')
                            page.reload()
                            tab(7)
                            for label240 in ('Ранее','Сейчас'):
                                page.get_by_label('A239 '+label240).fill('50')
                            tab(0)
                            board250.locator('summary').first.click()
                            review250.get_by_text('Сверено: 1.',exact=False).first.wait_for()
                            print('PASS 260 history',flush=True)
                        page.evaluate('window.print=()=>{}')
                        review250.get_by_role('button',name='PDF решений').click()
                        page.emulate_media(media='print')
                        pdf250=page.locator('#decision-print')
                        pdf250.wait_for()
                        assert '108,00' in pdf250.inner_text() and '27,99' in pdf250.inner_text()
                        (out/'pdf').mkdir(exist_ok=True)
                        page.pdf(path=out/'pdf'/'owner250.pdf',format='A4',margin={'top':'14mm','right':'15mm','left':'15mm','bottom':'16mm'})
                        page.evaluate("window.dispatchEvent(new Event('afterprint'))")
                        page.emulate_media(media='screen')
                        for name250 in ('Цены','Капитал','Стратегия'):
                            btn250=review250.get_by_role('option',name=name250,exact=True)
                            if btn250.count():
                                review250.get_by_label('Остальные разделы').select_option(label=name250)
                                shot('board250-'+{'Цены':'prices','Капитал':'money','Стратегия':'goal'}[name250],'[data-board250]')
                        page.reload()
                        tab(7)
                        for label240 in ('Ранее','Сейчас'):
                            page.get_by_label('A239 '+label240).fill('50')
                        tab(0)
                        board250.locator('summary').first.click()
                        review250.get_by_text('Сверено: 1.',exact=False).first.wait_for()
                        print('PASS 250',flush=True)
            finally:
                browser.close()
                import gc
                gc.collect()
            raise SystemExit(0)
        if os.getenv('PROFIT_HOME'):
            from test_owner_pulse import reports
            from test_owner_profit import prepare
            try:
                login()
                box.wait_for()
                markets=['wildberries','ozon','yandex']
                if os.getenv('CYCLE63'):
                    from seller63 import cycle63
                    cycle63(page,host,registry,config,box,upload,tab,shot)
                    raise SystemExit(0)
                for m in markets:
                    sample=reports(m)
                    coherent260=os.getenv('ACCEPT260') and not os.getenv('CHECK_HOLD260')
                    if coherent260 and m!='wildberries':
                        from test_delivery_watch import ozon_accruals,ym_services
                        books260=[]
                        for month260,delivery260 in [('07',55),('08',60)]:
                            books260.append(ozon_accruals(month260,'31',[
                                ('l'+month260,'Услуги доставки','Логистика',-delivery260,42,'P'+month260,None)])
                                if m=='ozon' else ym_services('2026-'+month260,'2026-'+month260+'-20',[
                                    ('Доставка',delivery260,'70'+month260,'test-sku')]))
                        sample=books260,sample[1]
                    if os.getenv('ASSORT_HOME') and m=='wildberries':
                        from test_native_finance_reviewed_registry import _replace
                        changes=[('2024-02-05','2026-08-18'),('2024-02-11','2026-08-24'),
                                 ('2024-02-12','2026-08-25'),('2024-02-18','2026-08-31')]
                        sample=([_replace(f,*changes) for f in sample[0]],'2026-08-18/2026-08-24,2026-08-25/2026-08-31')
                    prepare(m,sample,registry,config)
                    # Preserve the prior total but change its composition to exercise
                    # a non-zero opportunity alongside store and portfolio taxes.
                    doc=json.loads(config.read_text())
                    margin=doc['shops'][0]['supplements']['margin']
                    from test_scenario import sample as trial_sample
                    margin['products']['Набор тарелок']['trial']=trial_sample(sample[1].split(',')[-1],m)
                    if os.getenv('ASSORT_HOME'):
                        from test_assortment import sample as supply
                        for sku,product in margin['products'].items():
                            product['assortment']=supply(sku,product['unit'],sample[1].split(',')[-1],m)
                        del margin['products']['Набор тарелок']['trial']
                    for row in margin['rows']:
                        if row['sku']=='Варежки' and row['period']==0 and row['article'] in ('Логистика','Прочие переменные'):
                            row['amount']+=-500 if row['article']=='Логистика' else 500
                            margin['products'][row['sku']]['controls'][0][row['article']]['total']=row['amount']
                        if coherent260 and m=='wildberries' and row['sku']=='Кружка' and row['article']=='Логистика':
                            row['amount']=[500,3500][row['period']]
                            margin['products']['Кружка']['controls'][row['period']]['Логистика']['total']=row['amount']
                    if os.getenv('ASSORT_HOME'):
                        cups=margin['products'].pop('Варежки')
                        cups['group']=margin['products']['Кружка']['group']
                        cups['assortment']['sku']=cups['assortment']['supplierSku']='Чайная пара'
                        margin['products']['Чайная пара']=cups
                        for row in margin['rows']:
                            if row['sku']=='Варежки':
                                row['sku']='Чайная пара'
                        if m=='ozon':
                            margin['products']['Кружка']['assortment']['substitution']['peer']='Чайная пара'
                        from test_stock_calendar import sample as calendar_sample
                        for product in margin['products'].values():
                            row=product['assortment']
                            row['calendar']=calendar_sample(row)
                    config.write_text(json.dumps(doc))
                    page.goto(host+f'/dashboard/stores/{m}/import')
                    upload(*sample)
                logout()
                login()
                box.wait_for()
                page.goto(host+'/dashboard')
                panel=page.locator('#owner-pulse')
                panel.wait_for()
                tab(7)
                for m in markets:
                    sel=f'[data-market="{m}"]'
                    area=panel.locator(sel+' section[aria-label="Вклад товаров"]')
                    assert area.count()==1,panel.inner_text()[:1000]
                    assert ('528,06' if coherent260 and m=='wildberries' else '543,06') in area.inner_text(),area.inner_text()[:500]
                    if m=='wildberries' and not os.getenv('ACCEPT260'):shot('profit-before',sel)
                    for sku,n in [('Кружка',40),('Варежки',120),('Набор тарелок',50)]:
                        if os.getenv('ASSORT_HOME') and sku=='Варежки':
                            sku='Чайная пара'
                        area.get_by_label(sku+' Ранее').fill(str(n))
                        area.get_by_label(sku+' Сейчас').fill(str(n+1))
                    expected260=['118,00','142,06','+24,06'] if coherent260 and m=='wildberries' else ['103,00','157,06','+54,06','−20,98']
                    assert all(s in area.inner_text() for s in expected260),area.inner_text()[:900]
                    if os.getenv('ACCEPT260'):
                        area.get_by_text('Сохранить цены в браузере',exact=True).click()
                        area.get_by_text('Цены сохранены в этом браузере.').wait_for()
                        if m!=markets[-1]:continue
                        tab(0)
                        if os.getenv('SELLER63'):
                            from seller63 import inspect63
                            inspect63(page,shot)
                        if os.getenv('SELLER62'):
                            from seller62 import inspect62
                            inspect62(page,shot)
                        board=panel.locator('[data-board250]')
                        board.locator('summary').first.click()
                        review=board.locator('[data-review250]')
                        review.wait_for()
                        if os.getenv('SUITE380') in ('380','440','500'):
                            nav380=review.locator('[data-guide361]')
                            assert nav380.get_by_role('button').count()==4
                            review.get_by_label('Остальные разделы').select_option(label='Прогноз')
                            assert 'из 5' in review.inner_text()
                            review.get_by_role('button',name='Разбор',exact=True).click()
                            assert review.locator('[data-line250]').count()==6
                            review.get_by_text('Показать ещё',exact=False).first.click()
                            assert review.locator('[data-line250]').count()>6
                            review.get_by_text('Свернуть список',exact=True).click()
                        print('260',review.inner_text()[:850],flush=True)
                        save=review.get_by_text('Сохранить периоды в историю',exact=True)
                        if os.getenv('CHECK_HOLD260'):
                            assert save.count()==0 and 'Данные · 3' in review.inner_text()
                            assert '15,00' in review.inner_text()
                            shot('hold260','[data-board250]')
                            with page.expect_download() as event:
                                review.get_by_text('Выгрузить решения в CSV',exact=True).click()
                            data=event.value.path().read_text(encoding='utf-8-sig')
                            assert '15,00' in data and 'Продано по отчётам' not in data
                            print('PASS 260 inconsistent reports held')
                            raise SystemExit(0)
                        for _ in range(2):
                            save.click()
                            assert '9 из 9' in review.inner_text(),review.inner_text()[-400:]
                        shot('owner260','[data-board250]')
                        review.get_by_text('Архив',exact=True).first.click()
                        search=review.get_by_label('Поиск по решениям')
                        search.fill('Кружка')
                        assert review.locator('[data-line250]').count()==3,review.inner_text()
                        shot('archive260','[data-board250]')
                        with page.expect_download() as event:
                            review.get_by_text('Выгрузить решения в CSV',exact=True).click()
                        data=event.value.path().read_text(encoding='utf-8-sig')
                        assert data.count('Продано по отчётам')==9 and 'Варежки' in data
                        if os.getenv('SELLER63'):
                            from seller63 import csv63
                            csv63(data)
                        if os.getenv('SELLER62'):
                            from seller62 import csv62
                            csv62(data)
                        if os.getenv('SUITE290'):
                            suffix=os.getenv('SUITE380') or ('320' if os.getenv('SUITE320') else '290')
                            if suffix=='500':
                                review.get_by_text('Сбросить поиск',exact=True).click() if review.get_by_text('Сбросить поиск',exact=True).count() else None
                                queue500=review.locator('[data-tasks500]')
                                queue500.locator('summary').first.click()
                                assert 'Дальше по магазинам' in queue500.inner_text()
                                shot('tasks500','[data-board250]')
                                queue500.locator('summary').first.click()
                            import csv as csv320,io as io320
                            results320=list(csv320.reader(io320.StringIO(data),delimiter=';'))[1:]
                            assert all(len(r)==8 for r in results320)
                            def focus290(section,topic,market,sku):
                                review.get_by_role('button',name=section,exact=True).click()
                                review.get_by_label('Тема решения').select_option(label=topic)
                                review.get_by_label('Магазин решения').select_option(label=market+' · Учебный магазин')
                                search.fill(sku)
                                cards=review.locator('[data-line250]')
                                assert cards.count(),review.inner_text()[:850]
                                for card in cards.all():
                                    label=card.inner_text().splitlines()[0]
                                    assert market+' · Учебный магазин' in label and sku in label,label
                                    title=card.locator('b').first.inner_text()
                                    def same320(row):
                                        section320,store320,sku320,status320,text320,money320,detail320,action320=row
                                        if section320!=section or store320!=market+' · Учебный магазин':return False
                                        if sku and sku320!=sku:return False
                                        expected320=topic+' · '+title
                                        actual320=text320+(' · '+money320+' ₽' if money320 else '')
                                        normal320=lambda s:''.join(s.replace('−','-').split())
                                        return normal320(expected320)==normal320(actual320) and normal320(action320) in normal320(card.inner_text())
                                    assert any(same320(row) for row in results320),(title,topic,label)
                                assert not review.locator('[data-first259]').count()
                                shot('review'+suffix+'-'+market.split()[0]+'-'+topic, '[data-board250]')
                            focus290('Разбор','Вклад','WB','Кружка')
                            focus290('Разбор','Доставка','Ozon','Набор тарелок')
                            if os.getenv('SUITE380'):
                                focus290('Разбор','Динамика','WB','')
                                assert '24,06' in review.inner_text(),review.inner_text()[:900]
                                if suffix=='500':
                                    for market500 in ('WB','Ozon','Яндекс Маркет'):
                                        focus290('Разбор','Экономика товара',market500,'Кружка')
                                    focus290('Разбор','Полнота расчёта','Ozon','')
                                    focus290('План','Порог цены','WB','')
                                    focus290('План','Предел рекламы','Ozon','')
                                    review.get_by_text('Сбросить поиск',exact=True).click()
                                    review.get_by_label('Тема решения').select_option(label='Лимит закупки')
                                    assert any(r[4].startswith('Лимит закупки · ') and not r[5] and r[7] in review.inner_text() for r in results320)
                                    shot('limit500','[data-board250]')
                                if suffix in ('440','500'):
                                    focus290('Разбор','Рост затрат','WB','')
                                    assert '35,00' in review.inner_text(),review.inner_text()[:1050]
                                    focus290('Разбор','Причины снижения','WB','Кружка')
                                focus290('Разбор','На единицу','Ozon','Набор тарелок')
                                assert '54,51' in review.inner_text(),review.inner_text()[:900]
                                if suffix in ('380','440','500'):
                                    search.fill('54,51')
                                    assert review.locator('[data-line250]').count()>=1
                                    search.fill('"Набор тарелок"')
                                    assert review.locator('[data-line250]').count()==5
                                    focus290('План','Риск цены','Ozon','Набор тарелок')
                                search.fill('нет такого SKU')
                                assert not review.locator('[data-line250]').count()
                                review.get_by_text('Сбросить поиск',exact=True).click()
                            if os.getenv('SUITE320'):
                                focus290('План','Ассортимент','Яндекс Маркет','')
                                review.get_by_text('Сбросить поиск',exact=True).click()
                                review.get_by_label('Тема решения').select_option(label='Деньги')
                                assert 'Разные периоды магазинов' in review.inner_text()
                                shot('mixed'+suffix,'[data-board250]')
                            else:
                                focus290('Разбор','Закупочная цена','Яндекс Маркет','Кружка')
                            print('PASS filters '+suffix,flush=True)
                        logout()
                        login()
                        box.wait_for()
                        page.goto(host+'/dashboard')
                        panel.wait_for()
                        tab(0)
                        board.locator('summary').first.click()
                        review.wait_for()
                        assert 'Архив' in review.inner_text() and 'История' in review.inner_text(),review.inner_text()
                        print('PASS 260 three markets, repeated save, search, CSV, re-login')
                        raise SystemExit(0)
                    if os.getenv('ASSORT_HOME'):
                        area.get_by_text('Сохранить цены в браузере',exact=True).click()
                        area.get_by_text('Цены сохранены в этом браузере.').wait_for()
                        continue
                    area.get_by_text('Прогноз спроса и сценарии на неделю').click()
                    area.get_by_text('Результат, налоги и приоритеты').click()
                    trial=area.get_by_role('region',name='Сценарии на неделю')
                    msg=trial.inner_text()
                    assert '18 → 20' in msg and '90 до 81' in msg,msg
                    if m=='wildberries':
                        assert 'Отложить смену цены' in msg and 'Свободно 17' in msg,msg
                    else:
                        assert 'Допустимое снижение: 5 шт.' in msg and '+257,00' in msg,msg
                    if m=='yandex':
                        assert 'Нет сопоставимой группы' in msg and 'Дополнительный вклад' not in msg,msg
                    else:
                        assert 'Дополнительный вклад −3,00' in msg and 'органикой: 5' in msg,msg
                    shot('trial-'+m,sel+' section[aria-label="Сценарии на неделю"]')
                    area.get_by_label('Набор тарелок Сейчас').fill('')
                    assert trial.count()==0
                    area.get_by_label('Набор тарелок Сейчас').fill('51')
                    for button in area.get_by_text('Порог цены и варианты действий',exact=False).all():button.click()
                    area.get_by_text('Почему изменился вклад',exact=False).first.click()
                    assert '−60,00' in area.inner_text()
                    assert '130,50' in area.inner_text() and 'Даже без рекламы не хватает 20,98' in area.inner_text()
                    area.get_by_label('Постоянные и прочие расходы').fill('40,05')
                    area.get_by_label('Налоги').fill('17,01')
                    assert 'Расчётная чистая прибыль' not in area.inner_text()
                    area.get_by_label('Все товары учтены').check()
                    assert 'Расчётная чистая прибыль магазина: 100,00' in area.inner_text()
                    shot('net-'+m,sel+' section[aria-label="Вклад товаров"]')
                    split=area.locator('details').filter(has_text='Прибыль каждого SKU').last
                    split.locator('summary').click()
                    fields=split.locator('input')
                    for j in range(fields.count()):fields.nth(j).fill('0')
                    fields.first.fill('57,05')
                    assert 'должны дать ровно 57,06' in split.inner_text() and '· прибыль' not in split.inner_text()
                    fields.first.fill('57,06')
                    assert split.inner_text().count('· прибыль')==fields.count()
                    shot('allocation-'+m,sel+' section[aria-label="Вклад товаров"] details:has-text("Прибыль каждого SKU")')
                    split.locator('summary').click()
                    area.get_by_label('Налоги').fill('')
                    assert 'Расчётная чистая прибыль' not in area.inner_text()
                    area.get_by_text('Сохранить цены в браузере',exact=True).click()
                    area.get_by_text('Цены сохранены в этом браузере.').wait_for()
                    area.get_by_label('Кружка Ранее').fill('')
                    assert '157,06' not in area.inner_text()
                page.reload()
                if os.getenv('ASSORT_HOME'):
                    tab(6)
                    for m in markets:
                        section=panel.locator(f'[data-market="{m}"]')
                        for sku in ('Кружка','Чайная пара'):
                            section.get_by_label('Группа '+sku,exact=True).fill('Посуда')
                        section.get_by_text('Сохранить группы',exact=True).click()
                        section.get_by_text('Группы сохранены',exact=True).wait_for()
                    logout()
                    login()
                    page.goto(host+'/dashboard')
                    tab(6)
                    for m in markets:
                        assert panel.locator(f'[data-market="{m}"]').get_by_label('Группа Кружка',exact=True).input_value()=='Посуда'
                    tab(4)
                    assert 'Чайная пара' in panel.get_by_label('Общая очередь').inner_text(),panel.inner_text()[:900]
                    tab(2)
                    print('COMPARE',panel.get_by_label('Общие товары').inner_text(),flush=True)
                    tab(3)
                    block=page.get_by_role('region',name='Управление ассортиментом')
                    block.wait_for(timeout=8000)
                    budget=block.get_by_label('Общий бюджет')
                    budget.fill('500')
                    block.get_by_label('Резерв денег').fill('100')
                    assert all(t in block.inner_text() for t in ['366,00','+281,00','34,00','до 3 выкупов','Проверить вывод']),block.inner_text()
                    assert block.locator('tbody tr').count()==9
                    assert page.locator('#decision-navigation button').all_inner_texts()==titles
                    page.evaluate("window.print=()=>{window.printRequested=true}")
                    (out/'pdf').mkdir(exist_ok=True)
                    for kind,title in [('brief','Краткий PDF'),('full','Подробный PDF')]:
                        page.get_by_text(title,exact=True).click()
                        assert page.evaluate('window.printRequested')
                        assert page.locator('#decision-print article').count()==3
                        page.pdf(path=out/'pdf'/('equal-'+kind+'.pdf'),prefer_css_page_size=True,print_background=True)
                        page.evaluate("window.printRequested=false;dispatchEvent(new Event('afterprint'))")
                        assert not page.locator('#decision-print').count()
                    for i in range(8):
                        tab(i)
                        assert block.is_visible()==(i==3)
                        assert panel.locator('[aria-label="Вклад товаров"]').first.is_visible()==(i==7)
                        page.wait_for_timeout(200)
                        page.screenshot(path=out/f'equal-{i+1}.png')
                    tab(0)
                    panel.locator('[data-market="wildberries"] .decision-tool').first.click()
                    page.wait_for_timeout(300)
                    assert panel.locator('h1').inner_text()==titles[4]
                    assert panel.locator('[data-market="wildberries"]').evaluate('e=>e.getBoundingClientRect().top<innerHeight')
                    tab(3)
                    assert budget.input_value()=='500'
                    shot('assortment','[aria-label="Управление ассортиментом"]')
                    calendar=page.get_by_role('region',name='Календарь запасов')
                    assert '04.09.2026' in calendar.inner_text() and '16,00 ₽' in calendar.inner_text(),calendar.inner_text()
                    shot('stock-calendar','[aria-label="Календарь запасов"]')
                    shot('aged','[aria-label="Залежалые остатки"]')
                    cashplan=page.get_by_role('region',name='Пересчёт на 90 дней')
                    money='[aria-label="Пересчёт на 90 дней"]'
                    assert cashplan.locator('tbody tr').count()==3,cashplan.inner_text()
                    original=cashplan.inner_text()
                    shot('rolling',money)
                    cashplan.get_by_label('Задержка выплат').select_option('14')
                    assert original!=cashplan.inner_text()
                    cashplan.locator('summary').click()
                    shot('delay',money)
                    cashplan.get_by_label('Задержка выплат').select_option('7')
                    cashplan.locator('summary').click()
                    assert cashplan.inner_text()==original
                    budget.fill('300')
                    assert '+124,00' in block.inner_text() and '281,00' not in block.inner_text(),block.inner_text()
                    shot('assortment-tight','[aria-label="Управление ассортиментом"]')
                    assert '9,00 ₽' in calendar.inner_text(),calendar.inner_text()
                    budget.fill('99')
                    assert 'Резерв превышает' in block.inner_text() and '+124,00' not in block.inner_text()
                    assert calendar.count()==0
                    assert cashplan.count()==0
                    tab(7)
                    panel.get_by_label('Кружка Сейчас').first.fill('')
                    tab(3)
                    assert block.count()==0
                    print('PASS assortment')
                    raise SystemExit(0)
                page.get_by_text('Общий результат и расходы собственника').click()
                group=page.locator('section[aria-label="Итог по периоду"]').filter(has_text='Сводный результат')
                group.wait_for()
                assert '314,12' in group.inner_text() and 'WB' not in group.inner_text()
                for label,n in zip(['Расходы ранее','Налоги ранее','Расходы сейчас','Налоги сейчас'],['40','10','45','15']):
                    group.get_by_label(label).fill(n)
                group.get_by_label('Учтены все товары').check()
                assert '156,00 ₽ → 254,12 ₽ (+98,12 ₽)' in group.inner_text(),group.inner_text()
                assert 'прибыль 264,12 ₽ (+10,00 ₽)' in group.inner_text(),group.inner_text()
                shot('portfolio','[aria-label="Итог по периоду"]:has-text("Сводный результат")')
                group.get_by_label('Налоги сейчас').fill('')
                assert '254,12' not in group.inner_text()
                page.goto(host+'/dashboard/stores/ozon/import')
                upload([month('09','30',-18),month('10','31',-22)],'2026-09-01/2026-09-30,2026-10-01/2026-10-31')
                extra=page.locator('#extended-analysis')
                extra.locator('summary').first.click()
                extra.get_by_text('Недобор при текущем количестве',exact=False).click()
                assert '8,00' in extra.inner_text(),extra.inner_text()
                shot('extended','#extended-analysis')
                extra.get_by_text('Состав групп и закупочные цены').click()
                for code in ('42','43'):
                    extra.get_by_label('Группа '+code).fill('Общая')
                    extra.get_by_label('Закупка '+code).fill('90')
                extra.get_by_text('Применить группы').click()
                extra.get_by_text('Товарные группы · гипотезы',exact=False).click()
                assert 'Общая' in extra.inner_text() and 'После закупки: −4,00' in extra.inner_text(),extra.inner_text()
                shot('groups388','#extended-analysis')
                page.goto(host+'/dashboard')
                target='[data-market="ozon"] section[aria-label="Вклад товаров"]'
                direct=page.locator(target)
                tab(7)
                direct.wait_for()
                assert 'По строкам начислений XLSX' in direct.inner_text(),direct.inner_text()
                for code in ['42','43']:
                    for label in ['Ранее','Сейчас']:
                        direct.get_by_label(code+' '+label).fill('90')
                direct.get_by_text('Результат, налоги и приоритеты').click()
                for button in direct.get_by_text('Порог цены и варианты действий',exact=False).all():button.click()
                assert all(t in direct.inner_text() for t in ['−16,00','−4,00','16,00','112,00','вклад 28,00 ₽ (+16,00 ₽)']) and 'Расчётная чистая прибыль' not in direct.inner_text(),direct.inner_text()
                direct.get_by_text('Запомнить прогноз для 43').click()
                shot('director',target)
                direct.get_by_text('Сравнить варианты выхода из убытка').click()
                direct.get_by_label('Добавка после комиссии').fill('3')
                direct.get_by_label('Экономия доставки').fill('8')
                direct.get_by_label('Разовые затраты').fill('1')
                assert 'Снизить расходы на доставку · +7,00' in direct.inner_text()
                direct.get_by_text('Сохранить решение и цены').click()
                direct.get_by_text('Решение сохранено до следующего отчёта.').wait_for()
                shot('options',target)
                logout()
                login()
                box.wait_for()
                upload([month('10','31',-22),month('11','30',-19)],'2026-10-01/2026-10-31,2026-11-01/2026-11-30')
                page.goto(host+'/dashboard')
                tab(7)
                direct.get_by_text('Подставлена последняя',exact=False).wait_for()
                for button in direct.get_by_text('Порог цены и варианты действий',exact=False).all():button.click()
                assert direct.get_by_label('42 Сейчас').input_value()=='90'
                assert 'изменение после затрат +5,00 ₽ · отклонение −2,00' in direct.inner_text(),direct.inner_text()
                assert 'По статье: план +8,00 ₽ · факт +6,00 ₽ · ошибка −2,00' in direct.inner_text(),direct.inner_text()
                shot('director-check',target)
                direct.get_by_label('43 Ранее').fill('94')
                assert 'По статье: план' not in direct.inner_text()
                direct.get_by_label('43 Ранее').fill('90')
                direct.get_by_text('История себестоимости').click()
                shot('followup',target)
                direct.get_by_label('42 Ранее').fill('91')
                assert 'База изменилась' in direct.inner_text()
                logout()
                login('other')
                page.goto(host+'/dashboard')
                page.wait_for_timeout(600)
                assert not panel.count()
                print('PASS owner profit')
            finally:
                browser.close()
            raise SystemExit(0)
        if os.getenv('PULSE_HOME'):
            from test_owner_pulse import reports
            try:
                if os.getenv('CASE572')=='start588':
                    from start588 import exercise
                    assert pg570
                    login('other')
                    try:
                        exercise(page,host,calendar_users['other'],upload,out)
                    except Exception:
                        page.screenshot(path=out/'start588-diagnostic.png')
                        raise
                    raise SystemExit(0)
                if os.getenv('SELLER73')=='solo':
                    from solo73 import solo73
                    from sqlalchemy import select
                    async def fixture_identity():
                        assert str(engine.url)=='sqlite+aiosqlite:///:memory:'
                        async with AsyncSessionLocal() as db:
                            acct=(await db.scalars(select(MarketplaceAccount).filter_by(workspace_id='other',marketplace='ozon'))).one()
                            store=(await db.scalars(select(MarketplaceStore).filter_by(marketplace_account_id=acct.id))).one()
                            assert store.external_store_id is None
                            acct.identity_status='verified'
                            acct.external_account_id='synthetic-other'
                            store.external_store_id='7100'
                            await db.commit()
                    login('other')
                    if os.getenv('CASE572')=='binding586':
                        import hashlib, time as clock586
                        from unittest.mock import patch
                        assert pg570
                        def redeem586():
                            store_id=page.url.rstrip('/').split('/')[-2]
                            field=page.get_by_label('Одноразовый код Пульта')
                            button=page.get_by_role('button',name='Подтвердить магазин',exact=True)
                            code=secrets.token_urlsafe(32)
                            grant=dict(owner_user_id=calendar_users['other'],store_id=store_id,
                                marketplace='ozon',external_store_id='7100',external_account_id='synthetic-other',
                                code_sha256=hashlib.sha256(code.encode()).hexdigest(),
                                expires_at=int(clock586.time())+600)
                            with patch.dict(os.environ,STORE_BINDINGS_585_JSON=json.dumps([grant])):
                                for value,status in [(secrets.token_urlsafe(32),403),(code,200)]:
                                    field.fill(value)
                                    with page.expect_response(lambda r:r.url.endswith('/confirm-binding')) as response:
                                        button.click()
                                    assert response.value.status==status,response.value.status
                                    if status==403:
                                        page.get_by_text('Привязку не удалось подтвердить.',exact=False).wait_for()
                                        assert field.input_value()==''
                                        shot('rejected586','[data-binding74]')
                                page.locator('[data-binding74]').wait_for(state='detached')
                                box.wait_for()
                                shot('confirmed586','section[aria-label="Предпросмотр финансовых отчётов XLSX"]')
                            print('PASS 586 rejected, confirmed via UI',flush=True)
                        solo73(page,host,box,upload,shot,login,logout,redeem586)
                        print('PASS 586 decision and re-login',flush=True)
                        raise SystemExit(0)
                    solo73(page,host,box,upload,shot,login,logout,lambda:client.portal.call(fixture_identity))
                    print('PASS solo73',flush=True)
                    raise SystemExit(0)
                if os.getenv('SELLER72')=='empty':
                    from empty72 import empty72
                    login('other')
                    empty72(page,host,shot)
                    print('PASS empty72',flush=True)
                    raise SystemExit(0)
                login()
                box.wait_for()
                if pg570:
                    if os.getenv('CASE572')=='docs587':
                        from docs587 import verify
                    elif os.getenv('CASE572')=='owner587':
                        from owner587 import verify
                    elif os.getenv('CASE572')=='markets':
                        from markets572 import verify
                    elif os.getenv('CASE572')=='offline':
                        from offline572 import verify
                    elif os.getenv('CASE572')=='session580':
                        from session580 import verify
                    else:
                        from profiles570 import verify
                    verify(page,browser,bridge,host,secret,upload,shot,out)
                    raise SystemExit(0)
                if os.getenv('SELLER75'):
                    if os.getenv('SELLER87'):
                        from accuracy87test import verify87
                        verify87(page,box,upload,shot,login,logout,host)
                        if os.getenv('PILOT268'):
                            page.evaluate('()=>window.flush369()')
                            allowed="Object.fromEntries(Object.entries(localStorage).filter(([k])=>/^(owner239|forecast87|choice148|cost82):/.test(k)))"
                            state=page.evaluate(allowed) if native568 else identity['session'].read()
                            if native568:
                                assert page.evaluate("()=>!('__history369' in window)")
                                assert page.evaluate('async()=> (await indexedDB.databases()).length>0')
                                assert not identity['session'].read()
                            assert state and state==page.evaluate(allowed)
                            print('archive types',sorted(k.split(':')[0] for k in state),flush=True)
                            assert all(any(k.startswith(p+':') for k in state) for p in ['owner239','forecast87','choice148','cost82'])
                            other389=Host449(archive,calendar_users['other'],[])
                            assert not other389.read()
                            other389.close()
                            logout()
                            if native568:
                                fresh508=page.context
                                page.evaluate('()=>localStorage.clear()')
                                page.close()
                            else:
                                page.context.close()
                                fresh508=browser.new_context(viewport=dict(width=1360,height=920),service_workers='block')
                            page=fresh508.new_page()
                            attach369(page)
                            page.route('**/*',bridge)
                            login()
                            assert not page.evaluate(allowed)
                            page.goto(host+'/dashboard')
                            board=page.locator('[data-owner208]')
                            board.wait_for(timeout=20000)
                            page.wait_for_function(r"""()=>document.querySelector('[data-owner208]')?.innerText.replace(/\s/g,'').includes('706320,00')""",timeout=15000)
                            assert '163,42' in board.inner_text()
                            assert page.evaluate(allowed)==state
                            shot('restored508','[data-money62]')
                            if native568:
                                assert 'разные периоды' in board.locator('[data-owner529]').inner_text()
                                ym_hint=board.locator('[data-missing519]').first
                                ym_hint.locator('summary').click()
                                assert 'заказ' in ym_hint.inner_text().lower()
                                shot('missing519','[data-money62]')
                                ym_hint.locator('summary').click()
                            assert not page.locator('[data-money62] [role="alert"]').count()
                            assert board.locator('.s61grid').count()==3
                            for i,slug in enumerate(['ozon','ym','wb']):
                                card=board.locator('.s61grid').nth(i)
                                print('FIRST',slug,card.inner_text()[:320],flush=True)
                                if i:assert 'Нужны данные' in card.inner_text()
                                if slug=='ym':assert 'выкуп' in card.inner_text().lower()
                                if slug=='wb':assert 'номер отчёта' in card.inner_text().lower()
                            page.set_viewport_size(dict(width=390,height=844))
                            shot('mobile508','[data-money62]')
                            print('MOBILE overflow px',page.evaluate('document.documentElement.scrollWidth-innerWidth'),flush=True)
                            page.set_viewport_size(dict(width=1360,height=920))
                            board.locator('.s61grid').first.get_by_text('Разобрать →',exact=True).click()
                            assert '163,42' in page.locator('[data-detail62]').inner_text()
                            shot('action508','[data-money62]')
                            print('PASS 568 IndexedDB restore' if native568 else 'PASS 508 fresh context SQLite',len(state),flush=True)
                            # Two independent editors with the same authenticated synthetic seller.
                            if server569:
                                from devices569 import verify_devices
                                verify_devices(page,browser,host,bridge,attach369,service569,sessions569,cookie569,secret,out,state,allowed,archive)
                                print('PASS 569 complete',flush=True)
                                raise SystemExit(0)
                            second=Host449(archive,calendar_users['seller'],[(m,m,s) for m,s,*_ in bundles])
                            sibling=page.context.new_page()
                            attach369(sibling,second)
                            sibling.route('**/*',bridge)
                            sibling.goto(host+'/dashboard')
                            sibling.locator('[data-owner208]').wait_for(timeout=45000)
                            sibling.evaluate('()=>window.flush369()')
                            for tab508 in [sibling,page]:
                                panel508=tab508.locator('[data-money62]')
                                panel508.get_by_label('Магазин для сравнения').select_option(label='Ozon · Учебный магазин')
                                panel508.get_by_label('Подробный разбор').select_option(value='143')
                                panel508.locator('[data-profit239]').wait_for()
                                assert panel508.locator('[name=cost2]').input_value()=='3000'
                            def edit508(tab508,amount):
                                f=tab508.locator('[data-profit239]')
                                f.locator('[name=cost2]').fill(amount)
                                f.get_by_role('button',name='Пересчитать прибыль').click()
                            edit508(page,'3001')
                            page.evaluate('()=>window.flush369()')
                            edit508(sibling,'3002')
                            sibling.locator('[data-money62] [role=alert]').wait_for(timeout=15000)
                            sibling.get_by_text('Изменения не сохранены.',exact=False).wait_for(timeout=15000)
                            assert 'Сохранено для этого магазина' not in sibling.locator('[data-profit239]').inner_text()
                            sibling.locator('[data-money62]').first.scroll_into_view_if_needed()
                            sibling.screenshot(path=out/('native568-conflict.png' if native568 else 'pilot508-conflict.png'))
                            assert json.loads(sibling.evaluate("()=>localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('owner239:')))"))[2]=='3001'
                            if native568:
                                page.reload()
                                page.locator('[data-owner208]').wait_for()
                                page.evaluate('()=>window.flush369()')
                            persisted=page.evaluate(allowed) if native568 else identity['session'].read()
                            winner=next(value for k,value in persisted.items() if k.startswith('owner239:'))
                            assert json.loads(winner)[:3]==['10000','20000','3001']
                            sibling.close()
                            second.close()
                            if native568:
                                page.locator('[data-money62]').get_by_label('Магазин для сравнения').select_option(label='Ozon · Учебный магазин')
                                page.locator('[data-money62]').get_by_label('Подробный разбор').select_option(value='143')
                            edit508(page,'3000')
                            page.evaluate('()=>window.flush369()')
                            assert (page.evaluate(allowed) if native568 else identity['session'].read())==state
                            print('PASS 508 two editors; stale update rejected',flush=True)
                            if native568:
                                page.reload()
                                page.locator('[data-owner208]').wait_for()
                                page.evaluate('()=>window.flush369()')
                                assert page.evaluate(allowed)==state
                                for i in range(8):
                                    tab(i)
                                    shot('tab'+str(i+1),'#owner-pulse h1')
                                    print('PASS tab',i+1,flush=True)
                        print('PASS 87',flush=True)
                        raise SystemExit(0)
                    if os.getenv('SELLER86'):
                        from turns86test import verify86
                        verify86(page,box,upload,shot,login,logout,host)
                        print('PASS 86',flush=True)
                        raise SystemExit(0)
                    if os.getenv('SELLER85'):
                        from limits85test import verify85
                        verify85(page,box,upload,shot,login,logout,host)
                        print('PASS 85',flush=True)
                        raise SystemExit(0)
                    if os.getenv('SELLER84'):
                        from opportunities84test import verify84
                        verify84(page,box,upload,shot,login,logout,host)
                        print('PASS 84',flush=True)
                        raise SystemExit(0)
                    if os.getenv('SELLER83'):
                        from growth83test import verify83
                        verify83(page,box,upload,shot,login,logout,host)
                        print('PASS 83',flush=True)
                        raise SystemExit(0)
                    if os.getenv('SELLER82'):
                        from economy82test import verify82
                        verify82(page,box,upload,shot,login,logout,host)
                        print('PASS 82',flush=True)
                        raise SystemExit(0)
                    if os.getenv('SELLER81'):
                        from native81test import verify81
                        verify81(page,box,upload,shot,login,logout,host)
                        print('PASS 81',flush=True)
                        raise SystemExit(0)
                    if os.getenv('SELLER80'):
                        from business80test import verify80
                        verify80(page,box,upload,shot,login,logout,host)
                        print('PASS 80',flush=True)
                        raise SystemExit(0)
                    if os.getenv('SELLER79'):
                        from business79test import verify79
                        verify79(page,box,upload,shot,login,logout,host)
                        print('PASS 79',flush=True)
                        raise SystemExit(0)
                    if os.getenv('SELLER78'):
                        from plan78test import verify78
                        verify78(page,box,upload,shot,login,logout)
                        print('PASS 78',os.environ['SELLER78'],flush=True)
                        raise SystemExit(0)
                    if os.getenv('SELLER77'):
                        from supply77test import verify77
                        verify77(page,box,upload,shot,login,logout)
                        print('PASS 77',os.environ['SELLER77'],flush=True)
                        raise SystemExit(0)
                    if os.getenv('SELLER76'):
                        from quality76test import verify76
                        verify76(page,box,upload,shot,login,logout)
                        print('PASS 76',os.environ['SELLER76'],flush=True)
                        raise SystemExit(0)
                    from returns75test import journey75
                    journey75(page,box,upload,shot,login,logout)
                    print('PASS 75',os.environ['SELLER75'],flush=True)
                    raise SystemExit(0)
                if os.getenv('PICKER60') and not os.getenv('SELLER73') and os.getenv('SELLER74','cycle')=='cycle':
                    from picker60 import picker60
                    picker60(page,host)
                if os.getenv('SELLER74'):
                    if os.environ['SELLER74']=='cycle':
                        from solo74 import solo74
                        solo74(page,host,box,upload,shot,login,logout)
                    else:
                        from returns74test import test74
                        test74(page,box,upload,shot)
                    print('PASS 74',os.environ['SELLER74'],flush=True)
                    raise SystemExit(0)
                if os.getenv('SELLER73') in ('wb','ym'):
                    from full73 import run_full
                    run_full(os.environ['SELLER73'],page,box,upload,shot)
                    print('PASS full73',os.environ['SELLER73'],flush=True)
                    raise SystemExit(0)
                if os.getenv('SELLER72')=='trio':
                    from trio72 import trio72
                    trio72(page,host,box,upload,shot,login,logout)
                    print('PASS trio72',flush=True)
                    raise SystemExit(0)
                if os.getenv('SELLER72')=='follow':
                    from follow72 import follow72
                    follow72(page,host,box,upload,shot,login,logout)
                    print('PASS follow72',flush=True)
                    raise SystemExit(0)
                if os.getenv('SELLER71'):
                    from seller71 import run71
                    run71(page,host,box,upload,shot,login,logout)
                    raise SystemExit(0)
                if os.getenv('SELLER70'):
                    from seller70 import run70
                    run70(page,host,box,upload,shot,login,logout)
                    raise SystemExit(0)
                if os.getenv('SELLER69'):
                    from seller69 import run69
                    run69(page,host,box,upload,shot,login,logout)
                    raise SystemExit(0)
                if os.getenv('SELLER68'):
                    from seller68 import run68
                    run68(page,host,box,upload,shot,login,logout)
                    raise SystemExit(0)
                if os.getenv('SELLER67'):
                    from seller67 import run67
                    run67(page,host,box,upload,shot,login,logout)
                    raise SystemExit(0)
                if os.getenv('SELLER66'):
                    from seller66 import run66
                    run66(page,host,box,upload,shot,login,logout)
                    raise SystemExit(0)
                if os.getenv('SELLER65'):
                    from seller65 import run65
                    run65(page,host,box,upload,shot,login,logout)
                    raise SystemExit(0)
                if os.getenv('BULK410'):
                    from test_ozon326 import bulk_case
                    from time import monotonic
                    count500=300 if os.getenv('SIZE500') else 150
                    files410,p410=bulk_case(count500)
                    started500=monotonic()
                    upload(files410,p410)
                    uploaded500=monotonic()
                    page.goto(host+'/dashboard')
                    tab(0)
                    panel410=page.locator('#owner-pulse [data-board250]')
                    panel410.locator('summary').first.click()
                    review410=panel410.locator('[data-review250]')
                    review410.get_by_role('button',name='Разбор',exact=True).click()
                    review410.get_by_label('Тема решения').select_option(label='Из отчёта')
                    with page.expect_download() as d410:
                        review410.get_by_text('Выгрузить решения в CSV',exact=True).click()
                    def rows410(d):
                        return [r for r in csv.reader(io.StringIO(d.value.path().read_text(encoding='utf-8-sig')),delimiter=';') if len(r)==8 and r[4].startswith('Из отчёта · ') and r[2]]
                    rows=rows410(d410)
                    skus=sorted({r[2] for r in rows})
                    assert len(skus)==count500,(len(skus),rows[-2:],review410.inner_text()[:550])
                    print('Timing: upload, dashboard through CSV', uploaded500-started500,monotonic()-uploaded500,flush=True)
                    review410.get_by_text('Показать ещё',exact=False).first.click()
                    pager=review410.locator('[data-pages410]')
                    pager.get_by_text('В конец',exact=True).click()
                    assert 0<review410.locator('[data-line250]').count()<=24
                    shot('last500' if count500==300 else 'last410','[data-board250]')
                    search410=review410.get_by_label('Поиск по решениям')
                    search410.fill('"'+skus[-1]+'"')
                    cards410=review410.locator('[data-line250]')
                    assert cards410.count() and all(skus[-1] in c.inner_text().splitlines()[0] for c in cards410.all())
                    with page.expect_download() as filtered:
                        review410.get_by_text('Выгрузить решения в CSV',exact=True).click()
                    assert rows410(filtered)==rows
                    assert len(rows)==4*count500 and skus[-1]==str(100000+count500)
                    for i500 in range(1,count500+1):
                        expected500=[f'{1050+i500},00','120,00',f'{930+i500},00','30,00']
                        assert sorted(r[5] for r in rows if r[2]==str(100000+i500))==sorted(expected500),i500
                    shot('sku500' if count500==300 else 'sku410','[data-board250]')
                    print('PASS bulk410',len(skus),len(rows),skus[-1],flush=True)
                    raise SystemExit(0)
                for m in ['wildberries','ozon','yandex']:
                    page.goto(host+f'/dashboard/stores/{m}/import')
                    upload(*reports(m))
                watch.get_by_text('Зафиксировать новое решение').click()
                watch.get_by_label('Плановые затраты').fill('2')
                watch.get_by_text('Подставить цель',exact=False).click()
                assert watch.get_by_label('Цель после затрат').input_value()=='18,00'
                shot('guided','#delivery-watch')
                logout()
                login()
                box.wait_for()
                page.goto(host+'/dashboard')
                panel=page.locator('#owner-pulse')
                panel.wait_for()
                assert panel.locator('[data-market]').count()==3
                assert '500,05' in panel.inner_text()
                if os.getenv('SELLER61'):
                    from seller61 import review61
                    from accept60 import replace60
                    initial61=review61(page,shot,csv,io)
                    if os.getenv('SELLER64'):
                        from seller64 import raw64
                        raw64(page,shot,initial61)
                    replace60(page,host,box,upload,reports,initial61,shot,csv,io)
                    if os.getenv('SELLER64'):
                        raw64(page,shot,None)
                    page.locator('[data-expenses64] > summary').click()
                    change=page.locator('[data-change61][data-store="ozon"][data-kind="delivery"]')
                    change.click()
                    assert '+25,00 %' in change.inner_text()
                    focus=page.locator('[data-focus61]').inner_text()
                    assert '+24,00' in focus and '100,00' in focus and '125,00' not in focus,focus
                    shot('corrected61','[data-seller61]')
                    logout()
                    login('other')
                    with page.expect_response('**/api/today/first-run') as response:
                        page.goto(host+'/dashboard')
                    assert response.value.ok and not response.value.json().get('xlsx')
                    assert not panel.count()
                    print('PASS seller61',flush=True)
                    raise SystemExit(0)
                import re as match250
                tab(1)
                evidence250=panel.locator('[data-market="ozon"] summary').filter(has_text=match250.compile('Динамика и источник|Проверить сопоставимость'))
                assert evidence250.count()==2,panel.locator('[data-market="ozon"] summary').all_text_contents()
                shot('home','body')
                evidence250.first.click()
                shot('home-proof','#owner-pulse')
                evidence250.last.click()
                assert 'строки 4' in panel.locator('[data-market="ozon"]').inner_text()
                assert '56,25' in panel.locator('[data-market="ozon"]').inner_text()
                shot('home-ozon','[data-market="ozon"]')
                tab(0)
                panel.locator('[data-board250] summary').first.click()
                panel.locator('[data-review250]').wait_for()
                if os.getenv('RAW290'):
                    raw290=panel.locator('[data-review250]')
                    if os.getenv('PILOT60'):
                        from accept60 import check60
                        initial60=check60(page,raw290,shot,csv,io)
                    raw290.get_by_role('button',name='Разбор',exact=True).click()
                    raw290.get_by_label('Тема решения').select_option(label='Источники')
                    for market290 in ['WB','Ozon','Яндекс Маркет']:
                        raw290.get_by_label('Магазин решения').select_option(label=market290+' · Учебный магазин')
                        assert raw290.locator('[data-line250]').count()>0
                        if market290=='Ozon':
                            assert '+56,25 %' in raw290.inner_text() and '+16,00 %' in raw290.inner_text(),raw290.inner_text()
                        shot('raw'+os.getenv('SUITE380','320')+'-'+market290.split()[0],'[data-board250]')
                    if os.getenv('SUITE380') in ('380','440'):
                        raw290.get_by_label('Магазин решения').select_option(index=0)
                        raw290.get_by_label('Тема решения').select_option(label='Из отчёта')
                        assert raw290.locator('[data-line250]').count()>0
                        shot('native380','[data-board250]')
                else:
                    shot('three250','[data-board250]')
                tab(1)
                panel.locator('[data-market="wildberries"]').get_by_role('link',name='Открыть сверку',exact=False).click()
                page.wait_for_url(host+'/dashboard/stores/wildberries/import')
                box.wait_for()
                if os.getenv('PILOT60'):
                    from accept60 import replace60
                    replace60(page,host,box,upload,reports,initial60,shot,csv,io)
                logout()
                login('other')
                with page.expect_response('**/api/today/first-run') as response:
                    page.goto(host+'/dashboard')
                assert response.value.ok and not response.value.json().get('xlsx')
                assert not panel.count()
                print('PASS dashboard three stores, no supplements, target and isolation')
            finally:browser.close()
            raise SystemExit(0)
        if os.getenv('OWNER_MARKET'):
            from test_owner_watch import stage,periods
            m=os.environ['OWNER_MARKET']
            alias=ALIASES[m]
            panel=page.locator('#owner-watch')
            a,b=periods(m)
            try:
                enter(m)
                stage(m,a,0,registry,config)
                upload(*a)
                panel.wait_for()
                shot(alias+'-goals','#owner-watch')
                for k in ('ads','price','stock','returns'):
                    assert panel.count()==1
                    row=panel.locator('[data-area="'+k+'"]')
                    panel.locator('details').last.evaluate('e=>e.open=true')
                    row.locator('input').fill('6')
                    row.locator('button').click()
                    panel.locator('[data-outcome="'+k+'"]').wait_for()
                logout()
                enter(m)
                assert panel.locator('[data-outcome]').count()==4
                upload(a[0][::-1],a[1])
                assert 'До цели не хватило' not in panel.inner_text()
                stage(m,b,1,registry,config)
                upload(*b)
                panel.get_by_text('Сначала проверьте:',exact=False).wait_for()
                logout()
                enter(m)
                panel.wait_for()
                for k,amount in [('ads','+9,00'),('price','+6,00'),('stock','−15,00'),('returns','+5,00')]:
                    row=panel.locator('[data-outcome="'+k+'"]')
                    assert row.count()==1 and amount in row.inner_text(),row.inner_text()
                assert '21,00' in panel.inner_text()
                shot(alias+'-center','#owner-watch')
                panel.locator('[data-outcome] details').evaluate_all('xs=>xs.forEach(x=>x.open=true)')
                shot(alias+'-capital','[data-outcome="stock"]')
                shot(alias+'-ads','[data-outcome="price"]')
                logout()
                login('other')
                assert page.evaluate("async m=> (await fetch('/api/native-finance/stores/'+m+'/preview')).status",m)==404
                assert not panel.count()
                print('PASS owner',alias,'4 decisions, order, repeat, relogin, isolation')
            except Exception:
                print(page.locator('body').inner_text()[:1000])
                raise
            finally:browser.close()
            raise SystemExit(0)
        if os.getenv("TEST_MARKET"):
            m=os.environ['TEST_MARKET']
            alias=ALIASES[m]
            a,b=rounds(m)
            try:
                enter(m)
                upload(*a)
                watch.get_by_text('Зафиксировать новое решение').click()
                watch.get_by_label('Действие').select_option('route')
                watch.get_by_label('Цель после затрат').fill('10')
                watch.get_by_label('Плановые затраты').fill('2')
                watch.get_by_text('Сохранить решение',exact=True).click()
                watch.get_by_text('Следующий период:',exact=False).wait_for()
                shot(alias+'-saved','#delivery-watch')
                logout()
                enter(m,True)
                shot(alias+'-return','#delivery-watch')
                upload(a[0][::-1],a[1])
                assert 'Разница до затрат' not in watch.inner_text()
                upload(*b)
                assert '+12,00' in watch.inner_text(),watch.inner_text()
                assert 'Отклонение от цели' not in watch.inner_text()
                shot(alias+'-pending','#delivery-watch')
                expense,net,gap,verdict={
                    'wb':('2','+10,00','0,00','Цель достигнута'),
                    'ozon':('4,25','+7,75','−2,25','Цель не достигнута'),
                    'ym':('13','−1,00','−11,00','Не расширяйте тест')
                }[alias]
                watch.get_by_label('Фактические затраты').fill(expense)
                watch.get_by_text('Подтвердить выполнение и затраты').click()
                watch.get_by_text(verdict,exact=False).wait_for()
                logout()
                enter(m,True)
                check=watch.inner_text().replace(chr(160),' ')
                assert f'После затрат: {net} ₽' in check and f'Отклонение от цели: {gap} ₽' in check,check
                shot(alias+'-result','#delivery-watch')
                logout()
                login('other')
                status=page.evaluate("async m=> (await fetch('/api/native-finance/stores/'+m+'/preview')).status",m)
                assert status==404 and not watch.count()
                print('PASS',alias,'repeat, login, plan, isolation',net,gap)
            except Exception:
                print(page.locator('body').inner_text()[:1000])
                raise
            finally:browser.close()
            raise SystemExit(0)
        try:
            login()
            box.wait_for()
            shot('upload','section[aria-label="Предпросмотр финансовых отчётов XLSX"]')
            for m,s,books,periods,_ in bundles:
                page.goto(host+f'/dashboard/stores/{m}/import')
                raw=upload(books,periods)
                shot(ALIASES[m],'[data-owner]')
                if m=='ozon':
                    assert '75,00' in raw and 'Факт общего плана минус цель' in raw
                    shot('plan','#promo-allocation p:has-text("Факт общего плана минус цель")')
            page.goto(host+'/dashboard/stores/ozon/import')
            upload([month('09','30',-20),month('10','31',-25)],PERIODS)
            assert '+20,00 ₽' in page.locator('#statement').text_content()
            shot('before','#statement')
            scenario=page.locator('#savings')
            scenario.locator('input').first.fill('60')
            scenario.locator('input').last.fill('2')
            print('scenario',scenario.inner_text()[:620],flush=True)
            shot('decision','#savings')
            assert '10,00' in scenario.locator('.l-owner-values').inner_text()
            logout()
            login()
            page.get_by_text('Сохранённые сверки магазина',exact=False).first.click()
            assert '+20,00 ₽' in box.inner_text() and not page.locator('#statement').count()
            shot('history','details.l-owner')
            raw=upload([month('10','31',-25),month('11','30',-22)],'2026-10-01/2026-10-31,2026-11-01/2026-11-30')
            shot('after','#statement')
            assert '88,00' in raw and '-12,00' in page.locator('#statement').text_content()
            assert not page.locator('#savings').count()
            logout()
            login('other')
            assert page.evaluate("async()=> (await (await fetch('/api/auth/me')).json()).email")=='other@example.com'
            status=page.evaluate("async()=> (await fetch('/api/native-finance/stores/ozon/preview')).status")
            assert status==404,status
            assert not box.count()
            print('PASS session, multipart, history, follow-up, isolation')
        except Exception:
            print(page.locator('body').inner_text()[:460])
            raise
        finally:browser.close()
