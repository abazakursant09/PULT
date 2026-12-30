import pytest
from test_business79 import SCENES,book
from tasks.native_finance.business80 import TITLE,parse80,accumulate
from tasks.native_finance.xlsx import ReportError

# Supplier quotes and measured action outcomes, not marketplace charge lines.
CHOICES={'ozon':[('O1','Реклама','Центр',1,9000,14500,0,'реклама',11000),
                 ('O2','Перемещение','Казань',6,7000,16000,6,'перевозка',0)],
         'wildberries':[('W1','Перемещение','Тула',6,5000,19000,6,'перевозка',17500),
                        ('W2','Закупка','Тула',4,30000,23000,0,'покупка',20000)],
         'yandex':[('Y1','Распродажа','Москва',2,4000,6000,2,'остатки',6500),
                   ('Y2','Перемещение','Москва',6,8000,17000,6,'перевозка',0)]}


def docs80(m,stage=0,edit=None):
    files,sku,*_=SCENES[m]
    store='910703' if m=='yandex' else '7100'
    rows=[[TITLE,m,store,'2026-12',sku,'4006381333931',1,48000,8]]
    if stage<2:
        for k in range(stage*12,stage*12+12):
            year,month=divmod(11+k,12)
            units=(60 if month==11 else 30)+year
            rows.append(['Месяц',f'{2024+year}-{month+1:02}',units,20+month,10000+month*125,2,0,0,0])
    for key,kind,wh,qty,cost,gain,units,source,actual in CHOICES[m]:
        if stage==0:
            rows.append(['План',key,kind,sku,wh,qty,cost,gain,units,source])
        if stage==2 and actual:
            rows.append(['Факт',key,kind,sku,qty,actual])
    if edit:
        edit(rows)
    return files()+[book(rows)]


def part(stage,edit=None):
    return parse80(docs80('ozon',stage,edit)[-1],'ozon','7100',3)


def test_ledger():
    a=accumulate(part(0),part(1))
    b=accumulate(a,part(2))
    assert len(b['lines'][0]['months'])==24 and len(b['facts'])==1
    assert accumulate(b,part(2))==b and b['actions']==a['actions']
    assert accumulate(b,part(0,lambda r:r[-1].__setitem__(7,1)))['issue']
    assert accumulate(b,part(1,lambda r:r[1].__setitem__(2,1)))['issue']
    assert accumulate(None,part(2))['issue']


@pytest.mark.parametrize('edit',[lambda r:r[0].__setitem__(2,'9'),lambda r:r[1].__setitem__(6,32),
    lambda r:r[1].__setitem__(8,5000),lambda r:r[-1].__setitem__(3,'wrong'),lambda r:r.append(r[-1])])
def test_invalid(edit):
    with pytest.raises(ReportError):
        part(0,edit)
