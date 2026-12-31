from tasks.native_finance.outcome212 import outcome


SCOPE = dict(market="ozon", store="123", sku="001", start="2024-02-01", end="2024-02-29")
PLAN = dict(SCOPE, batch="007", decision="move-1", deadline="2024-02-05")
BASE = dict(SCOPE, batch="008", ref="control:2", contribution=10100, measured=True,
            independent=True, comparable=True, complete=True, treated=False)
FACT = dict(PLAN, complete=True, applied_on="2024-02-05", measured_through="2024-02-29",
            ref="actual:4", contribution=12050, expense=700, expense_ref="fees:2",
            donor_loss=1251, donor_ref="donor:3", baseline=BASE, revenue=999999)


def held(row):
    result = outcome(PLAN, row)
    assert result["status"] == "hold" and result["reason"] and result["net"] is None


def test_increment_only_after_both_deductions_including_loss():
    for market in ("wildberries", "ozon", "yandex"):
        fact = dict(FACT, market=market, baseline=dict(BASE, market=market))
        assert outcome(dict(PLAN, market=market), fact) == dict(status="ok", reason=None, net=-1)
    assert outcome(PLAN, dict(FACT, expense=0, donor_loss=0))["net"] == 1950
    assert outcome(PLAN, dict(FACT, donor_loss=1250))["net"] == 0
    assert outcome(PLAN, dict(FACT, contribution=-10, baseline=dict(BASE, contribution=-3000)))["net"] == 1039


def test_strict_scope_completion_and_dates():
    for field in PLAN:
        held(dict(FACT, **{field: "different"}))
    for change in (dict(complete=1), dict(ref=" "), dict(applied_on="2024-01-31"),
                   dict(applied_on="2024-02-06"), dict(applied_on="2024-02-30"),
                   dict(measured_through="2024-02-28"), dict(measured_through="2024-03-01")):
        held(dict(FACT, **change))


def test_no_control_no_effect():
    held(dict(FACT, baseline=None))
    for field in BASE:
        held(dict(FACT, baseline={k: v for k, v in BASE.items() if k != field}))
    for change in (dict(batch=PLAN["batch"]), dict(ref=FACT["ref"]), dict(treated=True),
                   dict(measured=False), dict(independent=False), dict(comparable=False),
                   dict(complete=False), dict(contribution=True), dict(sku="1"),
                   dict(end="2024-02-28")):
        held(dict(FACT, baseline=dict(BASE, **change)))


def test_revenue_and_unverified_zeros_cannot_replace_evidence():
    for field in ("contribution", "expense", "expense_ref", "donor_loss", "donor_ref"):
        held({k: v for k, v in FACT.items() if k != field})
    for change in (dict(expense=False), dict(donor_loss=-1), dict(contribution=12050.0),
                   dict(expense=0, expense_ref=""), dict(donor_loss=0, donor_ref=None)):
        held(dict(FACT, **change))
