import csv,io
from decimal import Decimal

def verify82(page,box,upload,shot,login,logout,host):
    from test_mass82 import full82
    rail=page.locator('aside.s-rail')
    panel=page.locator('[data-money62]')
    labels=['Вклад по SKU','Стоимость продажи','Почему изменился вклад','Убыточные SKU','Пороги по товару','Итог ассортимента']
    def home():
        rail.locator('a.s-nav[href="/dashboard"]').click()
        panel.wait_for()
        panel.get_by_role('button',name=labels[0],exact=True).click(timeout=15000)
    def exported():
        board=page.locator('[data-board250]')
        board.locator('summary').first.click()
        with page.expect_download() as event:
            board.get_by_text('Выгрузить решения в CSV',exact=True).click()
        rows=csv.reader(io.StringIO(event.value.path().read_text(encoding='utf-8-sig')),delimiter=';')
        return [(r[4].split(' · ')[0],Decimal(r[5].replace(',','.')) if r[5] else None)
                for r in rows if len(r)>5 and r[4].split(' · ')[0] in labels]
    upload(full82(),'')
    print('Uploaded',flush=True)
    home()
    field=panel.locator('[data-input82]')
    field.wait_for(timeout=9000)
    assert not panel.locator('[data-option62] .text-right b').count()
    shot('hold','[data-money62]')
    field.locator('summary').click()
    field.get_by_label('Себестоимость SKU',exact=True).fill('50')
    field.get_by_label('Расходы вне XLSX',exact=True).fill('1')
    field.get_by_label('Период цены').select_option(value='')
    field.get_by_role('checkbox').check()
    field.get_by_role('button',name='Заменить расходы для всех').click()
    panel.locator('[data-option62] .text-right b').first.wait_for(timeout=8500)
    if field.get_attribute('open') is not None:
        field.locator('summary').click()
    sample=[]
    for i,tag in enumerate(['profit','cost','bridge','rank','price','summary']):
        panel.get_by_label('Подробный разбор').select_option(value=str(89+i))
        print(tag,panel.locator('[data-detail62]').inner_text()[:560],flush=True)
        shot(tag,'[data-money62]')
        sample.append([Decimal(''.join(v.split()).replace('₽','').replace('−','-').replace(',','.')) for v in panel.locator('[data-option62] .text-right b').all_inner_texts()])
    actual=exported()
    values=[[v for k,v in actual if k==label and v is not None] for label in labels]
    print('CSV',[(len(a),sum(a),a[:5]) for a in values],sample,flush=True)
    assert all(a==b[:len(a)] for a,b in zip(sample,values))
    assert len(values[0])==150 and sum(values[0])==1200
    assert sum(x for x in values[0] if x<0)==-570
    assert len(values[3])==60 and sum(values[3])==-570
    assert '300 из 300 позиций' in page.locator('body').inner_text()
    assert sum(values[2])==450 and values[5]==[1200]
    logout()
    login()
    home()
    assert exported()==actual
    print('PASS 82 reload',flush=True)
