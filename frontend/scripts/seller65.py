import csv,io
from test_history203 import financial,inventory
from books65 import books65
from test_native_finance_reviewed_registry import _replace

def run65(page,host,box,upload,shot,login,logout):
    panel=page.locator('[data-money62]')
    def send(m,files):
        page.goto(host+'/dashboard/stores/'+m+'/import')
        box.wait_for()
        upload(files,'')
    def home():
        page.goto(host+'/dashboard')
        panel.wait_for()
    def show(i,filename):
        if i in (0,21,26,33):
            panel.locator(f'[data-view62="{i}"]').click(timeout=5000)
        else:
            panel.get_by_label('Подробный разбор').select_option(value=str(i))
        print(filename,panel.locator('[data-detail62]').all_inner_texts(),flush=True)
        shot(filename,'[data-money62]')
    def export():
        board=page.locator('[data-board250]')
        board.locator('summary').first.click()
        with page.expect_download() as dl:
            board.get_by_text('Выгрузить решения в CSV',exact=True).click()
        rows=list(csv.reader(io.StringIO(dl.value.path().read_text(encoding='utf-8-sig')),delimiter=';'))
        return [r for r in rows if r[0]=='Деньги продавца']
    for m in ['wildberries','ozon','yandex']:
        stock=inventory(m)
        files=financial(m)+stock+[stock[0]]
        if m=='ozon':files=[_replace(b,('2026','2025')) for b in files]
        send(m,files)
    logout()
    login()
    box.wait_for()
    home()
    assert panel.locator('.s63totals button').count()==3
    show(16,'stock')
    show(17,'goods')
    show(19,'claims')
    show(20,'month')
    rows=export()
    stockrows=[r for r in rows if r[4].startswith('Остатки и продажи ·')]
    assert sorted((r[2],r[5]) for r in stockrows)==[('321','2000,00'),('42','220,00'),('test-sku','89,00')],stockrows
    assert 'не свободный' in next(r[6] for r in stockrows if r[2]=='321')
    assert all(('3 шт.' if r[2]=='test-sku' else '12 шт.') in r[6] for r in stockrows)
    print('joined',[(r[1],r[2],r[3],r[5],r[6][:135]) for r in rows if r[4].startswith(('Остатки и продажи ·','Экономика SKU ·'))],flush=True)
    docs,_=books65('ozon')
    if __import__('os').getenv('OLDER65'):
        send('ozon',[_replace(b,('2026','2025')) for b in [docs[1],docs[0],docs[1]]])
        home()
        assert '176,00' in ' '.join(r[5] for r in export() if r[4].startswith('Экономика SKU ·') and r[2]=='42')
        print('PASS older65')
        return
    send('ozon',[docs[1],docs[0],docs[1]])
    home()
    market=panel.get_by_label('Магазин для сравнения')
    market.select_option(value='ozon')
    show(17,'ozon')
    result=export()
    assert not any(r[1].startswith('Ozon') and r[4].startswith('Остатки и продажи ·') and r[5] for r in result)
    def goods(lines):
        return sorted((r[2],r[5]) for r in lines if r[1].startswith('Ozon') and r[4].startswith('Экономика SKU ·'))
    print('SKU',goods(result),flush=True)
    assert goods(result)==[('42','326,00'),('43','310,00')],goods(result)
    send('ozon',[docs[0],_replace(docs[1],('>-105<','>-505<'))])
    home()
    market.select_option(value='ozon')
    show(18,'loss')
    assert '74,00' in panel.inner_text()
    panel.locator('[data-plan65]').first.click()
    assert 'Дни 1–7' in panel.inner_text()
    shot('decision','[data-money62]')
    page.set_viewport_size({'width':390,'height':844})
    assert panel.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
    shot('mobile','[data-money62]')
    page.set_viewport_size({'width':1360,'height':920})
    last=export()
    assert goods(last)==[('42','-74,00'),('43','310,00')],goods(last)
    def others(records):
        return sorted(r for r in records if r[1].startswith(('WB ·','Яндекс Маркет ·')))
    assert others(result)==others(last) and others(result)
    print('PASS seller65',flush=True)
