from datetime import date,timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import pytest
from tasks.native_finance.owner_plan import reviewed_portfolio,scope,forecast
from test_native_finance_reviewed_registry import _fixture,_snapshot,_replace
from hashlib import sha256

END=date(2026,5,31)


def case(path):
    bundles,snapshots=[],{}
    for alias in ("wb","ozon","ym"):
        market,shop,periods,_,files,claims=_fixture(alias)
        edits={"wb":[("2024-02-05","2026-05-18"),("2024-02-11","2026-05-24"),
                     ("2024-02-12","2026-05-25"),("2024-02-18","2026-05-31")],
               "ym":[],"ozon":[("2026-09","2026-04"),("2026-10","2026-05"),
                               (".09.2026",".04.2026"),(".10.2026",".05.2026")]}[alias]
        for a,b in edits:
            periods=periods.replace(a,b)
        files=[_replace(f,*edits) for f in files]
        for file,claim in zip(files,claims):
            claim["sha256"]=sha256(file).hexdigest()
            for a,b in edits:
                claim["periods"]=[p.replace(a,b) for p in claim["periods"]]
        registry=_snapshot(path/(alias+".json"),claims)
        bundles.append((market,shop,files,periods,registry))
        weeks=[dict(end=str(END-timedelta(days=7*(4-i))),units=q,availableDays=7,comparable=True)
               for i,q in enumerate([8,6,7,9,7])]
        row=dict(sku="A",localSku=alias+"-01",mappingVerified=True,source="Синтетика "+alias+" · строка 2",
                 group="Тестовая группа",available=1,inbound=1,arrivalVerified=True,weeks=weeks,
                 pack=2 if alias=="wb" else 1,minimum=1,unit=1000,margin={"wb":400,"ozon":200,"ym":20}[alias],
                 fixed=200 if alias!="ozon" else 0)
        snapshots[market,shop]=dict(owner="demo",asOf=str(END),rows=[row],
              scope=scope(market,shop,files,periods.split(",")))
    funds=dict(owner="demo",asOf=str(END),inventory={"A":6},budget=7000,reserve=800,
               stores={m:s for m,s in snapshots})
    return bundles,snapshots,funds


def test_cycle(tmp_path):
    b,s,f=case(tmp_path)
    p=reviewed_portfolio(b,s,f)["ozon"]["ownerPlan"]
    assert p["effect"]=="1800" and p["free"]=="0" and p["reserve"]=="800"
    assert {r["market"]:r["qty"] for r in p["rows"]}=={"wb":4,"ozon":2,"ym":0}
    assert all(r["errors"]==[2,0] for r in p["rows"])
    b[0][2].append(b[0][2][0])
    assert reviewed_portfolio(b[::-1],s,f)["ozon"]["ownerPlan"]==p


@pytest.mark.parametrize("change",["owner","missing","pack","source","date","gap","scope","inbound","duplicate","funds","group","weeks","order"])
def test_hold(tmp_path,change):
    b,s,f=case(tmp_path)
    snap=s["ozon","7100"]
    r=snap["rows"][0]
    if change=="owner": snap["owner"]="other"
    if change=="missing": del s["ozon","7100"]
    if change=="pack": r["pack"]=None
    if change=="source": r["source"]=""
    if change=="date": snap["asOf"]="2026-09-30"
    if change=="gap": r["weeks"][1]["availableDays"]=3
    if change=="scope": snap["scope"]=("ozon","7100",(),())
    if change=="inbound": r["arrivalVerified"]=False
    if change=="duplicate": snap["rows"].append(r)
    if change=="funds": f["reserve"]=8000
    if change=="group": r["group"]="Иная группа"
    if change=="weeks": r["weeks"]=r["weeks"][-3:]
    if change=="order": r["weeks"].reverse()
    for v in reviewed_portfolio(b,s,f).values():
        assert set(v["ownerPlan"])=={"hold"} and v["logisticsGrowth"]["rows"]


if __name__=="__main__":
    with TemporaryDirectory() as tmp:
        output=reviewed_portfolio(*case(Path(tmp)))
        print(json.dumps({dict(wildberries="wb",ozon="ozon",yandex="ym")[k]:v for k,v in output.items()},default=str))
