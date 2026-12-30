from tasks.native_finance.wb321 import extract
from test_native_finance_reviewed_registry import _replace, _wb
from test_selfservice import read


def _view(files):
    return read("wildberries", files, shop="7100")


def test_ordinary_wb_only_goods_are_proven():
    files = _wb()
    view = _view(files)
    card, = extract(view)
    assert card["sku"] == "321" and card["status"] == "check"
    assert card["amount"] == 200000 and "до отдельных расходов" in card["title"]
    for text in ("Комиссия WB уже учтена", "не вычтены", "не прибыль", "501", "502"):
        assert text in card["detail"]
    for text in ("Количество", "Srid", "RRD ID", "себестоимость"):
        assert text in card["action"]
    assert extract(_view(files + [files[1]])) == [card]
    assert extract(view) == [card]


def test_replaced_week_recomputes_instead_of_accumulating():
    files = _wb()
    replacement = [_replace(raw, (">1000<", ">950<")) for raw in files[:2]]
    original, = extract(_view(files))
    changed, = extract(_view(replacement + files[2:]))
    assert changed["sku"] == original["sku"] == "321"
    assert changed["amount"] == 195000 and original["amount"] == 200000


def test_conflicting_parts_or_repeated_sku_never_produce_money():
    view = _view(_wb())
    row, = view["skuBasis"]["rows"]
    for rows in ([row, dict(row, realization="1,00 ₽")],
                 [dict(row, realizationParts={"sales": "1,00 ₽", "returns": "0,00 ₽"})],
                 [dict(row, refs=[])]):
        card, = extract(dict(view, skuBasis=dict(view["skuBasis"], rows=rows)))
        assert card["status"] == "hold" and card["amount"] is None


def test_partial_delivery_is_not_a_full_charge():
    view = _view(_wb())
    partial = dict(sku="321", status="partial", forward="40,00 ₽", refs=["WB № 501, строка 3"])
    view["skuLogistics"] = dict(period=view["skuBasis"]["period"], rows=[partial])
    card, = extract(view)
    assert card["amount"] == 200000 and "40,00 ₽ (не вычтено)" in card["detail"]
    assert partial["refs"][0] in card["detail"]
    partial["drag"] = "40,00 ₽"
    card, = extract(view)
    assert card["amount"] is None and card["status"] == "hold"
