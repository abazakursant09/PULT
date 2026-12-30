from tasks.native_finance.drivers213 import drivers


PLAN = dict(forecast=60, fee=30, donor_loss=10)
ACTUAL = dict(contribution=320, baseline=dict(contribution=200), expense=45, donor_loss=4)


def test_margin_vs_control_and_signed_cost_changes():
    delta = drivers(PLAN, ACTUAL, 71)
    assert delta == dict(margin=20, expense=-15, donor=6)
    assert sum(delta.values()) == 71 - PLAN["forecast"]


def test_negative_forecast_and_offsetting_changes():
    plan = dict(forecast=-20, fee=0, donor_loss=10)
    actual = dict(contribution=-35, baseline=dict(contribution=-20), expense=5, donor_loss=0)
    assert drivers(plan, actual, -20) == dict(margin=-5, expense=-5, donor=10)


def test_zero_net_and_forecast():
    plan = dict(forecast=0, fee=0, donor_loss=0)
    actual = dict(contribution=5, baseline=dict(contribution=5), expense=0, donor_loss=0)
    assert drivers(plan, actual, 0) == dict(margin=0, expense=0, donor=0)


def test_held_or_inconsistent_net():
    assert drivers(PLAN, ACTUAL, None) is None
    assert drivers(PLAN, ACTUAL, 70) is None


def test_plan_requires_explicit_integer_amounts():
    for key in PLAN:
        assert drivers({k: v for k, v in PLAN.items() if k != key}, ACTUAL, 71) is None
        for value in (True, 0.0, "0", None):
            assert drivers(dict(PLAN, **{key: value}), ACTUAL, 71) is None
