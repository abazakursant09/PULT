from tasks.native_finance.choice224 import choice


CHECK = dict(name="Проверка", saved=500, cost=200)
PACK = dict(name="Переупаковка", saved=800, cost=600)
CHANGE = dict(name="Смена поставщика", saved=1000, cost=1100)


def skipped(options):
    result = choice(options)
    assert result["name"] is None and result["net"] is None
    assert isinstance(result["note"], str) and result["note"]


def test_unique_maximum_after_costs_not_largest_gross_savings():
    result = choice([PACK, CHANGE, CHECK])
    assert result["name"] == "Проверка" and result["net"] == 300
    assert result["note"] and result == choice([CHECK, CHANGE, PACK])


def test_strictly_positive_with_explicit_zero_cost():
    skipped([CHANGE, dict(CHECK, saved=200)])
    assert choice([dict(PACK, saved=1, cost=0)])["net"] == 1


def test_only_a_tie_at_the_top_prevents_selection():
    skipped([CHECK, dict(PACK, cost=500)])
    assert choice([CHECK, PACK, dict(CHANGE, cost=800)])["name"] == CHECK["name"]


def test_missing_or_ambiguous_options_block_comparison():
    for options in (None, [], [None], [CHECK, None], [CHECK, {}],
                    [CHECK, dict(PACK, name=" ")], [CHECK, dict(PACK, name=" Проверка ")]):
        skipped(options)
    for key in ("saved", "cost"):
        skipped([CHECK, {k: v for k, v in PACK.items() if k != key}])
        for value in (None, True, False, -1, 1.0, "0"):
            skipped([CHECK, dict(PACK, **{key: value})])
