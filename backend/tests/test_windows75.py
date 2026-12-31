from test_history203 import read, book
from test_ozon221 import HEAD, SHOP
from test_ozon75 import _month, SALES, RETURNS, full75


def reasons(date='01.10.2026',qty=1):
    return book([SHOP,HEAD+['Тип возврата','Причина возврата'],
                 *[[order,'15.10.2026',date,'42',qty,'Готов к получению',
                    'Клиентский возврат','Не подошёл размер'] for order in ('A-001','B-002')]])


def windows75():
    def ops(prefix,fee):
        return [(prefix,*SALES[0][1:]),(prefix,*RETURNS[0][1:]),(prefix,*RETURNS[1][1:3],-fee)]
    return [_month('07','31',ops('C-003',22)+ops('D-004',18)),_month('08','31',ops('E-005',16))]


def test_change():
    docs=windows75()
    rows=read('ozon',docs)['returns75']['rows']
    assert sorted(r['reverse'] for r in rows)==[1600,1800,2200],rows


def test_repeat():
    docs=full75()+[reasons()]
    view=read('ozon',docs)
    rows=view['returns75']['rows']
    assert [r['reason'] for r in rows]==['Не подошёл размер']*2,view.get('returns219')
    reordered=read('ozon',[docs[-1],*docs[:-1]])['returns75']['rows']
    for row in reordered:
        assert {ref.split(',')[0] for ref in row['refs']} == {'Файл 1','Файл 2','Файл 3'}


def test_no_guess():
    for extra in [reasons(qty=2), reasons('12.10.2026')]:
        assert all(not row['reason'] for row in read('ozon',full75()+[extra])['returns75']['rows'])

