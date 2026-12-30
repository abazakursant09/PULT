from test_standalone10 import linked_ym,linked_wb,read,book,read_xlsx,ym_services,_pay,_event
from tasks.native_finance.item_bridge import wb_rows

def ym_case(other=False):
    docs=linked_ym()
    docs[-1]=ym_services('2026-05','2026-05-03',[('Доставка',70,'703','test-sku'),('Размещение товаров',5,'704' if other else '703','test-sku')])
    docs[2]=_pay([_event('555',89,'703','test-sku','803'),_event('556',4,'703','test-sku','803',source='Компенсация за скидку'),
                  _event('557',1,'703','test-sku','803',source='Возврат компенсации за скидку',kind='Удержание')],92)
    return docs

def wb_case(mismatch=False):
    docs=linked_wb()
    for i in [1,3]:
        sheet,=read_xlsx(docs[i])
        rows=[[row.get(j) for j in range(1,22)] for _,row in sheet.rows]
        rows[0]+=['Хранение','Услуга по обработке товара']
        rows[1]+=[9 if mismatch else 10,3]
        docs[i]=book([[float(x) if type(x).__name__=='Decimal' else x for x in row] for row in rows])
    return docs

def test_controls():
    for m,books,total in [('wildberries',wb_case(),2600),('yandex',ym_case(),200)]:
        result=read(m,books)['itemAudit']
        assert result==read(m,books[::-1]+[books[0]])['itemAudit']
        assert sum(result['items'][0]['fees'].values())==total,result
    assert 'Хранение' not in read('wildberries',wb_case(True))['itemAudit']['items'][0]['fees']
    assert 'Размещение и комиссия' not in read('yandex',ym_case(True))['itemAudit']['items'][0]['fees']
