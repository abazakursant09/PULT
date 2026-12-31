import pytest
from hashlib import sha256
from test_native_finance_sku_charges import ozon_accruals
from test_native_finance_reviewed_registry import _snapshot
from test_unified_accruals import sample, PERIODS
from tasks.native_finance.native_intake import build_configured_intake_preview
from tasks.native_finance.xlsx import ReportError
from tasks.native_finance.summary_history import history


def test_large(tmp_path):
    books = [ozon_accruals("09","30",[(str(i),"Услуги доставки","Логистика",-1,42,"pos",None)
                                      for i in range(50001)]), sample("10",-100)]
    def read(path):
        return build_configured_intake_preview("ozon","7100",books,PERIODS,reviewed_path=path)
    with pytest.raises(ReportError):
        read(None)
    registry = _snapshot(tmp_path/'book.json',[dict(market="ozon",shop="7100",sha256=sha256(b).hexdigest(),
        export_ref=f"demo-{i}",review_ref=f"review-{i}",source="reviewed_cabinet_download",periods=[p])
        for i,(p,b) in enumerate(zip(PERIODS.split(","),books))])
    view = read(registry)
    assert view['comparison']['totals'][0][1:3] == ["50 001,00 ₽","100,00 ₽"]
    assert all(d['status']=='accepted' for d in view['documentReview']['documents'])


def test_persistent_summary(tmp_path):
    db=tmp_path/'summary.sqlite'
    owner=('one','key','ozon','7100')
    books=[sample('09',-80),sample('10',-100)]
    view=build_configured_intake_preview('ozon','7100',books,PERIODS,reviewed_path=None)
    assert history(db,owner)==[]
    first=history(db,owner,view,books)
    assert history(db,owner,view,list(reversed(books)))==first==history(db,owner)
    assert history(db,('two',*owner[1:]))==[]
    assert history(db,(*owner[:-1],'7101'))==[]
    assert first[0]['totals'][0][2]=='+20,00 ₽'
    for i in range(10):
        history(db,owner,view,[books[0],bytes([i])])
    assert len(history(db,owner))==8
    view['documentReview']['documents'][0]['status']='hold'
    with pytest.raises(ValueError):
        history(db,owner,view,books)


def test_group_and_week():
    from test_native_finance_sku_fixtures import book
    def make(month,end,label,amount):
        return book([[f"Период: с 01.{month}.2026 по {end}.{month}.2026"],
          ["ID магазина","7100"],
          ["ID начисления","Дата начисления","Группа услуг","Тип начисления","Сумма итого, руб.","SKU","Группа товаров"],
          ["1",f"2026-{month}-04","Услуги доставки","Логистика",amount,42,"Книги"],
          ["2",f"2026-{month}-30","Услуги доставки","Логистика",-10,43,label]])
    books=[make("09","30","A",-51),make("10","31","B",-50)]
    data=build_configured_intake_preview('ozon','7100',books,PERIODS,reviewed_path=None)
    split=data["comparison"]["breakdown"]
    assert len(split["weeks"])==4 and split["weeks"][0]["delta"]=="1,00 ₽"
    assert {g["label"]:g["after"] for g in split["groups"]}=={
        "Группа: Книги":"-50,00 ₽","Без однозначной группы":"-10,00 ₽"}
