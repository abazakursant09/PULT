from dataclasses import replace
import pytest
from tasks.native_finance.supply_review import Offer,allocate

wb=Offer("wb","A",2,3,5,1000,400,200,"fixture:1")
ozon=Offer("ozon","A",1,1,6,1000,200,0,"fixture:2")
ym=Offer("ym","B",1,1,2,1000,50,110,"fixture:3")


def test_all_markets():
    result=allocate([ym,ozon,wb],{"A":6,"B":2},7000,800)
    assert result==allocate([wb,ym,ozon],{"B":2,"A":6},7000,800)
    assert result["plan"]["wb","A"]["units"]==4
    assert result["plan"]["ozon","A"]["units"]==2
    assert result["remaining"]=={"A":0,"B":2}
    assert result["effect"]==1800
    assert result["unallocated"]==0 and result["reserve"]==800


@pytest.mark.parametrize("bad",[dict(pack=None),dict(minimum=0),dict(demand=None),
                                 dict(evidence=""),dict(fixed=None),dict(unit=False)])
def test_missing(bad):
    with pytest.raises(ValueError):
        allocate([replace(wb,**bad)],{"A":6},7000,800)


def test_duplicate_and_budget():
    with pytest.raises(ValueError):
        allocate([wb,wb],{"A":6},7000,800)
    assert not allocate([wb],{"A":6},4999,800)["plan"]
    assert not allocate([wb],{"A":3},7000,0)["plan"]
