from collections import defaultdict
import pytest
from tasks.native_finance import item_bridge, source350


@pytest.mark.parametrize("n",[99,100,101,1000])
def test_coverage(monkeypatch,n):
    mock=lambda *a:(defaultdict(dict),{},set())
    monkeypatch.setattr(item_bridge,"wb_rows",mock)
    goods=[dict(sku=str(i),realization="20,00 ₽",refs=["Лист 1"]) for i in range(n)]
    freight=[dict(sku=str(i),before="20,00 ₽",after="15,00 ₽",drag="5,00 ₽",status="reduced",refs=["Лист 2"]) for i in range(n)]
    view=dict(skuBasis=dict(period="2026-03",rows=goods),skuLogistics=dict(period="2026-03",rows=freight,unmatched=0))
    audit=item_bridge.project("wildberries","example",[],view)
    assert len(audit["items"])==n and audit["owner"]["covered"]
    assert audit["items"][-1]["delivery"]==500
    freight[-1]["sku"]=freight[0]["sku"]
    assert not item_bridge.project("wildberries","example",[],view)["owner"]["covered"]


def test_ozon_through_storage(tmp_path):
    from test_ozon326 import bulk_case
    from test_owner_pulse import build_configured_intake_preview,history,overview
    files,periods=bulk_case(150)
    key=("test","shop","ozon","7100")
    scope=[("shop","test","ozon","7100")]
    db=tmp_path/"bulk.sqlite"
    for order in (files,files[::-1]):
        view=build_configured_intake_preview("ozon","7100",order,periods,reviewed_path=None)
        history(db,key,view,order)
        shop=overview(db,scope,"test")[0]
        assert len({r["sku"] for r in shop["source350"] if r["sku"]})==150
        assert shop["count"]==1
        assert not overview(db,scope,"other")

