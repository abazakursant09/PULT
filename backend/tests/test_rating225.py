import pytest

from tasks.native_finance.rating225 import rating


ROW = dict(supplier="A", batch="01", total=100, good=1)


def test_weighted_cost_rounded_once_and_exact_repeats():
    rows = [ROW, ROW.copy(), dict(ROW, batch="02", total=201, good=9),
            dict(ROW, supplier="B", batch="03", total=30)]
    expected = [dict(supplier="B", unit=30, batches=1),
                dict(supplier="A", unit=31, batches=2)]
    assert rating(rows) == rating(rows[::-1]) == expected


def test_failed_batches_count_toward_cost_and_ties_sort_by_supplier():
    rows = [dict(ROW, supplier="B", batch="02", total=150),
            dict(ROW, supplier="C", batch="03", good=0),
            ROW, dict(ROW, batch="04", total=50, good=0)]
    assert rating(rows) == [dict(supplier="A", unit=150, batches=2),
                            dict(supplier="B", unit=150, batches=1)]


def test_integer_precision():
    assert rating([dict(ROW, total=10**20 + 1, good=10)])[0]["unit"] == 10**19 + 1


@pytest.mark.parametrize("change", [dict(total=101), dict(good=2), dict(supplier="B")])
def test_conflicting_batch_rejects_entire_rating(change):
    assert rating([ROW, dict(ROW, **change)]) == []


@pytest.mark.parametrize("rows", [None, [], [ROW, None], [ROW, {}], [dict(ROW, good=0)]])
def test_no_usable_input(rows):
    assert rating(rows) == []


@pytest.mark.parametrize("change", [
    dict(supplier=" "), dict(batch=None), dict(total=-1), dict(total=True),
    dict(total=1.5), dict(good=-1), dict(good=False), dict(good="1"),
])
def test_invalid_batch_cannot_bias_ranking(change):
    assert rating([ROW, {**ROW, "batch": "02", **change}]) == []
