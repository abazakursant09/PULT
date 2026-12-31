from tasks.native_finance.draft217 import draft


CASE = dict(market="ozon", store="shop-01", sku="002", batch="lot-03",
            packed=18, received=10, restored=3, paid=1205, outstanding=70001,
            refs=["акт-1", "фото-2"])


def test_factual_inquiry_separates_estimate_from_payments():
    for market in ("wildberries", "ozon", "yandex"):
        text = draft(dict(CASE, market=market, profit=999999))
        for part in (market, "shop-01", "002", "lot-03", "акт-1", "фото-2",
                     "проверить", "Упаковано: 18", "Принято: 10", "Восстановлено: 3",
                     "расхождение: 5 шт.", "12,05 руб.", "\nОценка непокрытой себестоимости: 700,01 руб."):
            assert part in text
        for part in ("прибыл", "999", "требуем", "выплатить", "автоматически"):
            assert part not in text.lower()


def test_unknown_cost_does_not_imply_zero_or_prevent_verification():
    text = draft(dict(CASE, received=0, restored=0, paid=0, outstanding=None))
    assert "расхождение: 18 шт." in text and "0,00 руб." in text
    assert "себестоимости" not in text


def test_closed_or_inconsistent_cases():
    for change in (dict(received=18, restored=0), dict(received=19), dict(restored=8),
                   dict(restored=9), dict(outstanding=0)):
        assert draft(dict(CASE, **change)) is None


def test_missing_or_invalid_fields():
    assert draft(None) is None
    for key in CASE:
        assert draft({k: v for k, v in CASE.items() if k != key}) is None
    for key in ("packed", "received", "restored", "paid", "outstanding"):
        for value in (-1, True, 1.5, "1"):
            assert draft(dict(CASE, **{key: value})) is None
    for change in (dict(market="other"), dict(store=" "), dict(sku=2), dict(batch="x\ny"),
                   dict(refs=[]), dict(refs="акт"), dict(refs=["акт", " "]), dict(refs=[1])):
        assert draft(dict(CASE, **change)) is None
