import pytest
from tasks.native_finance.verified_offers import project, fingerprint


@pytest.mark.parametrize("market", ["wildberries","ozon","yandex"])
def test_scoped_evidence(market):
    start, end = "2024-01-01","2024-01-31"
    period = start+"/"+end
    binding = market,"7100",(period,),("synthetic",)
    s = dict(market=market,store="7100",sku="demo",period=period,basis="gross")
    op = dict(scope=s,key="ad",article="ads",amount="10.01",ref="ad:1")
    group = dict(scope=s, expected_positions=["p"], position_total=100, position_ref="control",
        positions=[dict(scope=s,campaign="C",key="p",realized=100,units=1,cutoff=end,ref="sales:1")],
        charges=[dict(campaign="C",position=None,operation=op)],
        controls=[dict(scope=s,article=k,keys=["ad"] if k=="ads" else [],
                       amount="10.01" if k=="ads" else 0,ref="verified")
                  for k in ("ads","commission","logistics","other")])
    campaign=dict(id="C",market=market,store="7100",start=start,end=end,cutoff=end,
                  spend="10.01",spend_ref="ad:1",expected_skus=["demo"],evidence=[group])
    extra=dict(owner="x",binding=fingerprint(binding),evidence=dict(campaigns=[campaign]))
    def read():
        return project(binding,"x",extra)["campaignContribution"][0]
    assert read()["status"]=="verified", read()
    assert read()["skus"][0]["afterAds"]=="89,99\u00a0₽"
    campaign["spend"]="10.02"
    assert read()["status"]=="hold"
    campaign["store"]="7101"
    with pytest.raises(ValueError):
        read()
    with pytest.raises(ValueError):
        project(binding,"y",extra)
