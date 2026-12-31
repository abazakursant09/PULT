from test_economy12 import read,book,wb_case,ym_case,read_xlsx
from tasks.native_finance.expense_audit import ozon_notes

def ozon_control(total):
    rows=[['Период: с 01.05.2026 по 31.05.2026'],['ID магазина','7100'],
          ['ID начисления','Дата начисления','Группа услуг','Тип начисления','Сумма итого, руб.','SKU']]
    for i,(group,name,value) in enumerate([('Продажи','Выручка',100),('Продвижение и реклама','Реклама',-10),
            ('Удержания','Удержание',-3),('Компенсации','Компенсация',6),('Компенсации','Сторно компенсации',-1)]):
        rows.append([str(i+1),'2026-05-01',group,name,value,'42'])
    if total is not None:
        rows.append(['Итого',None,None,None,total])
    return ozon_notes({'one':read_xlsx(book(rows))})[0]

def test_footer_and_reversals():
    line=ozon_control(92)
    assert 'Итог XLSX совпал' in line and 'Компенсации: 5,00' in line
    assert 'Реклама: −10,00' in line and 'Удержания: −3,00' in line
    assert 'Расхождение с итогом −0,01' in ozon_control(92.01)
    assert 'Нет контрольной строки' in ozon_control(None)

def test_wb_shared_only_once():
    files=wb_case()
    audit=read('wildberries',files+[files[0]])['itemAudit']
    assert audit['owner']['shared']=='20000'
    assert 'детализация удержаний' in audit['owner']['gaps']
    assert any('разница −88,00' in n for n in audit['notes'])

def test_ym_no_second_debit():
    files=ym_case()
    audit=read('yandex',files+[files[2]])['itemAudit']
    assert audit['items'][0]['fees']['Компенсации со сторно']==-300
    assert not audit['owner']['gaps']
    assert read('yandex',ym_case(True))['itemAudit']['owner']['gaps']

