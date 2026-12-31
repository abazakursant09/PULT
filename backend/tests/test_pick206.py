from tasks.native_finance.pick206 import pick


def item(sku, extra=2, cost=100):
    return dict(sku=sku, market='ozon', stock=extra + 1, extra=extra, cost=cost,
                sold=1, days=30, horizon=30, balance=100, incoming=99)


def test_pick_preserves_rows_and_orders_by_frozen_cost():
    a, b, c = item('A', 1, 200), item('B', 2, 100), item('C', 5, 50)
    rows = [b, c, a]
    before = [dict(r) for r in rows]
    result = pick(rows)
    assert rows == before
    assert result == [c, a, b]
    assert all(x is y for x, y in zip(result, [c, a, b]))


def test_duplicate_excludes_entire_sku_even_if_one_row_invalid():
    good = item('good')
    rows = [item('A'), item('A'), good, item('B'), item(' B ', cost=None)]
    assert pick(rows) == pick(rows[::-1]) == [good]


def test_no_proxy_stock_invalid_numbers_or_stale_demand():
    assert pick([]) == []
    for key in ('extra', 'stock', 'cost'):
        for value in (None, 0, -1, True, 1.5, '2'):
            assert pick([{**item('A'), key: value}]) == []
    for change in (dict(stock=1), dict(sold=2), dict(days=None), dict(sku=' ')):
        assert pick([{**item('A'), **change}]) == []
