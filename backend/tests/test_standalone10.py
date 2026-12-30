from test_native_finance_sku_charges import ym_charge_fixture
from test_native_finance_sku_fixtures import book
from tasks.native_finance.xlsx import ReportError, read_xlsx

def market_books():
    books=ym_charge_fixture()
    for i,month in [(1,'2026-04'),(3,'2026-05')]:
        sheet,=read_xlsx(books[i])
        books[i]=book([['Месяц отчета',month]]+[[row.get(j) for j in range(1,max(row)+1)] for _,row in sheet.rows])
    return books

from test_selfservice import read,reports
from test_delivery_watch import rounds
from tasks.native_finance.summary_history import history
from tasks.native_finance.owner_pulse import overview
from tasks.native_finance.native_intake import coverage
import pytest


def test_source_combo():
    books=market_books()
    result=read('yandex',books)
    assert result['skuBasis']['rows'][0]['realization']=='−56,50 ₽'
    assert read('yandex',books[::-1]+[books[0]])['skuBasis']==result['skuBasis']
    with pytest.raises(ReportError, match=r'^Финансовый заголовок не на ожидаемой строке\. Проверьте исходный XLSX\.$'):
        read('yandex',ym_charge_fixture())
    assert not read('yandex',reports('yandex')[0])['skuBasis']['rows']


def test_review_changes(tmp_path):
    p=tmp_path/'local.sqlite'
    k=('a','b','wildberries','7100')
    for files,period in rounds('wildberries'):
        history(p,k,read('wildberries',files),files)
    shop=overview(p,[('b','Demo','wildberries','7100')],'a')[0]
    assert shop['count']==2
    assert next(l for l in shop['lines'] if l['key']=='delivery')['followUp']['change']==-1200
    assert len(shop['forms'])==2
    assert shop['coverage']


def test_ozon_unallocated():
    view=read('ozon',reports('ozon')[0])
    assert view['coverage'] == [
        'Начисления со ссылкой на строки XLSX: 2 из 2 позиций «SKU за период». '
        'Полнота всех расходов магазина за оба периода отдельно не подтверждена.'
    ]
    assert not view['comparison'].get('bookedSku')
    assert 'Нельзя распределить все видимые начисления по SKU' in coverage('ozon', dict(view, native81=[]))[0]

from test_native_finance_sku_charges import ym_services
from test_native_finance_sku_basis_ym import _pay,_event
def linked_wb():
    files=reports('wildberries')[0]
    for i in [1,3]:
        sheet,=read_xlsx(files[i])
        rows=[[r.get(j) for j in range(1,19)] for _,r in sheet.rows]
        rows[0]+=['RRD ID','Количество','Дата продажи']
        rows[1]+=[100+i,1,rows[1][1]]
        rows[2]+=[200+i,None,rows[1][1]]
        rows[1][13]=rows[2][13]='synthetic-sale-'+str(i)
        rows[2][8]=321
        rows[2][11]='К клиенту при продаже'
        files[i]=book([[float(x) if type(x).__name__=='Decimal' else x for x in row] for row in rows])
    return files

def linked_ym():
    files=market_books()
    files[2]=_pay([_event('555',89,'703','test-sku','803')],89)
    files[-1]=ym_services('2026-05','2026-05-03',[('Доставка',70,'703','test-sku')])
    return files


@pytest.mark.parametrize('market,build,expected',[('wildberries',linked_wb,'1885,00₽'),('yandex',linked_ym,'19,00₽')])
def test_linked_delivery(market,build,expected):
    files=build()
    view=read(market,files)
    assert expected in ''.join(view['coverage'][0].split())
    assert read(market,files[::-1]+[files[0]])['coverage']==view['coverage']

