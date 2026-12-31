from tasks.native_finance.compare213 import compare


SCOPE = dict(market="ozon", store="s1", sku="001", start="2024-02-01", end="2024-02-29")
MATCH = dict(SCOPE, batch="a", decision="move", deadline="2024-02-05")
PLAN = dict(MATCH, forecast=100)
BASE = dict(SCOPE, batch="b", ref="control", contribution=500, measured=True,
            independent=True, comparable=True, complete=True, treated=False)
ACTUAL = dict(MATCH, complete=True, applied_on="2024-02-03", measured_through=SCOPE["end"],
              ref="actual", contribution=650, expense=30, expense_ref="fees",
              donor_loss=20, donor_ref="loss", baseline=BASE)


def test_signed_variance_after_deductions():
    for contribution, net, variance in ((700, 150, 50), (650, 100, 0), (540, -10, -110)):
        assert compare(PLAN, dict(ACTUAL, contribution=contribution)) == dict(
            status="ok", reason=None, net=net, variance=variance)


def test_positive_integer_forecast_required_on_plan():
    held = dict(status="hold", reason="invalid_forecast", net=None, variance=None)
    assert compare(MATCH, dict(ACTUAL, forecast=100)) == held
    for value in (None, True, 0, -1, 100.0, "100"):
        assert compare(dict(PLAN, forecast=value), ACTUAL) == held


def test_outcome_holds_preserve_reason_without_amounts():
    for actual, reason in ((None, "missing_input"),
                           (dict(ACTUAL, decision="other"), "mismatch_decision"),
                           (dict(ACTUAL, baseline=None), "unmatched_baseline")):
        assert compare(PLAN, actual) == dict(status="hold", reason=reason, net=None, variance=None)
