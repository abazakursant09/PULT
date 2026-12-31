import csv,io
from test_history203 import financial,inventory
from books65 import books65
from test_native_finance_reviewed_registry import _replace

def run66(page,host,box,upload,shot,login,logout):
    panel=page.locator('[data-money62]')
    def send(m,files):
        page.goto(host+'/dashboard/stores/'+m+'/import')
        box.wait_for()
        upload(files,'')
    def home():
        page.goto(host+'/dashboard')
        panel.wait_for()
        panel.locator('[data-view62="21"]').click()
        print(panel.inner_text(),flush=True)
    def export():
        board=page.locator('[data-board250]')
        board.locator('summary').first.click()
        with page.expect_download() as dl:
            board.get_by_text('Выгрузить решения в CSV',exact=True).click()
        rows=list(csv.reader(io.StringIO(dl.value.path().read_text(encoding='utf-8-sig')),delimiter=';'))
        items=[r for r in rows if r[0]=='Деньги продавца' and r[4].startswith('Расчёт по товару ·')]
        print([(r[2],r[5]) for r in items],flush=True)
        assert len(items)==len(set(r[2] for r in items))
        return {r[2]:r[5] for r in items}
    docs,_=books65('ozon')
    for m in ['wildberries','yandex']:
        send(m,financial(m)+inventory(m))
    send('ozon',[docs[1],docs[0],docs[1]])
    home()
    market=panel.get_by_label('Магазин для сравнения')
    for m in ['wildberries','yandex','ozon']:
        market.select_option(value=m)
        print(m,panel.inner_text(),flush=True)
        shot(m,'[data-money62]')
    def select():
        market.select_option(value='ozon')
        panel.locator('[data-option62]').filter(has_text='42').first.click(timeout=4000)
    select()
    price=panel.get_by_label('Себестоимость за штуку')
    price.fill('100,00')
    panel.get_by_text('Пересчитать',exact=True).click()
    shot('cost','[data-money62]')
    first=export()
    assert first['42']=='126,00' and first['43']=='310,00',first
    logout()
    login()
    box.wait_for()
    home()
    select()
    assert price.input_value()=='100,00'
    assert '126,00' in panel.inner_text()
    send('ozon',[docs[0],_replace(docs[1],('>-105<','>-505<'))])
    home()
    select()
    assert '274,00' in panel.inner_text() and '126,00' not in panel.inner_text()
    shot('loss','[data-money62]')
    page.set_viewport_size({'width':390,'height':844})
    assert panel.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
    shot('mobile','[data-money62]')
    page.set_viewport_size({'width':1360,'height':920})
    assert export()=={**first,'42':'-274,00'}
    panel.get_by_text('Удалить цену',exact=True).click()
    assert price.input_value()=='' and '74,00' in panel.inner_text()
    assert first=={'321':'912,00','test-sku':'17,00','42':'126,00','43':'310,00'},first
    print('PASS seller66',flush=True)
