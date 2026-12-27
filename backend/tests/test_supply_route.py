"""Synthetic request through the real multipart route. No external database."""
import json
from datetime import datetime, timedelta, timezone
from functools import partial
from types import SimpleNamespace
import pytest
from fastapi import FastAPI,HTTPException
from fastapi.testclient import TestClient
from routers import native_finance as router
from tasks.native_finance.native_intake import build_configured_intake_preview
from test_owner_portfolio import case


def setup_demo(path, monkeypatch):
    bundles, snapshots, funds=case(path)
    registry=path/'exports.json'
    plans=path/'stocks.json'
    exports=[]
    access={}
    for m,s,files,periods,p in bundles:
        snapshots[m,s]["id"]=m
        access[m]=SimpleNamespace(marketplace=m,external_store_id=s)
        with open(p, encoding="utf-8") as file:
            records=json.load(file)["exports"]
        for r in records:
            r["export_ref"]=m+"-"+r["export_ref"]
            exports.append(r)
    registry.write_text(json.dumps(dict(version=1,exports=exports)),encoding="utf-8")
    plans.write_text(json.dumps(dict(version=1,expires=(datetime.now(timezone.utc)+timedelta(hours=1)).isoformat(),
                                    shops=list(snapshots.values()),funds=funds)),encoding="utf-8")
    monkeypatch.setattr(router.settings,"native_finance_preview_enabled",True)
    monkeypatch.setattr(router.settings,"native_finance_supply_path",str(plans))
    monkeypatch.setattr(router.settings,"native_finance_reviewed_exports_path",str(registry))
    monkeypatch.setattr(router,"_LIMIT",router._SlidingWindow())
    async def active(db,user,key):
        if key not in access:
            raise HTTPException(404)
        return access[key],None
    app=FastAPI()
    app.include_router(router.build_preview_router(get_db=lambda:None,get_current_user=lambda:SimpleNamespace(id="demo"),
        owned_active_store=active,intake_builder=partial(build_configured_intake_preview,reviewed_path=str(registry))),prefix="/api")
    return TestClient(app),bundles,access,plans,registry


@pytest.mark.parametrize("mode",["normal","foreign","expired","revoked","scope","bad","disabled","peer_missing"])
def test_route(tmp_path,monkeypatch,mode):
    client,bundles,access,path,registry=setup_demo(tmp_path,monkeypatch)
    doc=json.loads(path.read_text(encoding="utf-8"))
    doc["funds"]["inventory"]["not-in-the-plan"]=998
    if mode=="peer_missing":
        peer=next(item for item in doc["shops"] if item["scope"][0]=="ozon")
        assert len(peer["scope"][3])==6
        peer["scope"][3].pop()
    if mode=="foreign": del access["ozon"]
    if mode=="expired": doc["expires"]="2020-01-01T00:00:00+00:00"
    if mode=="revoked":
        records=json.loads(registry.read_text(encoding="utf-8"))
        records["exports"].pop()
        registry.write_text(json.dumps(records),encoding="utf-8")
    if mode=="scope": doc["shops"][0]["scope"][3].pop()
    if mode=="disabled": monkeypatch.setattr(router.settings,"native_finance_preview_enabled",False)
    path.write_text("{" if mode=="bad" else json.dumps(doc),encoding="utf-8")
    market,_,files,periods,_=bundles[0]
    resp=client.post(f"/api/native-finance/stores/{market}/preview",params={"periods":periods},
                     files=[("files",("x.xlsx",b)) for b in files])
    if mode=="disabled":
        assert resp.status_code==404
        return
    assert resp.status_code==200,resp.text
    data=resp.json()
    assert data["logisticsGrowth"]["rows"] and resp.headers["cache-control"]=="no-store"
    if mode=="normal":
        assert data["ownerPlan"]["effect"]=="1800"
        assert data["ownerPlan"]["remaining"]=={"A":0}
        assert "not-in-the-plan" not in resp.text
    else:
        assert set(data["ownerPlan"])=={"hold"}
