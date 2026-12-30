from tasks.native_finance.fill207 import attach


def item(**changes):
    return dict(dict(sku='321', market='ozon', stock=15, balance=20, incoming=10,
                     sold=3, days=7, horizon=30, cost=1050, extra=2), **changes)


def test_round_up_and_refresh():
    row = item()
    report = dict(items=[row])
    attach(report)
    assert row['auto207'] == dict(sold=3, days=7, stock=15, needed=13, cost=1050, extra=2)
    row.update(sold=0)
    attach(report)
    assert row['auto207']['needed'] == 0 and row['auto207']['extra'] is None
    row.update(sold=None, stock=None, cost=None)
    attach(report)
    assert row['auto207'] == dict(sold=None, days=7, stock=None, needed=None, cost=None, extra=None)


def test_stock_is_not_balance_or_incoming():
    row = item(market='wildberries', stock=None)
    attach(dict(items=[row]))
    assert row['auto207']['stock'] is None and row['auto207']['extra'] is None
    assert row['auto207']['needed'] == 13


def test_duplicates_and_mixed_scope():
    rows = [item(), item(sku=' 321 '), item(sku='42', stock=0, extra=0)]
    attach(dict(items=rows))
    assert all(v is None for r in rows[:2] for v in r['auto207'].values())
    assert rows[-1]['auto207']['extra'] == 0
    rows[0]['market'] = 'yandex'
    attach(dict(items=rows))
    assert all(v is None for r in rows for v in r['auto207'].values())


def test_no_defaults_for_invalid_inputs():
    for changes in (dict(days=0), dict(horizon=None), dict(sold=True), dict(sold=-1)):
        row = item(cost=0, **changes)
        attach(dict(items=[row]))
        auto = row['auto207']
        assert auto['needed'] is auto['extra'] is auto['cost'] is None
