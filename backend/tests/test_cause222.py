from tasks.native_finance.cause222 import cause
from tasks.native_finance.ozon220 import extract
from test_native_finance_sku_fixtures import book
from test_ozon221 import HEAD, ROW, SHOP


def test_one_vote_per_address_and_no_inference():
    rows = [dict(address="a", cause="Брак", qty=10),
            dict(address="a", cause=" брак "),
            dict(address="b", cause="Брак"),
            dict(address="c", cause="Размер"),
            dict(address="d", cause=None, reason="Брак"),
            dict(address="e", cause="Брак", status="hold"),
            dict(address=None, cause="Брак")]
    result = cause(rows)
    assert result["top"] == "Брак" and result["count"] == 2
    assert result["unknown"] == 3 and result["note"]


def test_conflicts_missing_and_ties():
    rows = [dict(address="a", cause="Брак"), dict(address="a", cause="Размер")]
    for data, unknown in (([], 0), (rows, 1), (rows + [
            dict(address="b", cause="Брак"), dict(address="c", cause="Размер")], 1)):
        result = cause(data)
        assert result["top"] is None and result["count"] == 0
        assert result["unknown"] == unknown


def test_tracking_uses_only_explicit_reason():
    def event(headers, values):
        raw = book([SHOP, HEAD + headers, ROW + values])
        row, = extract(raw, "7100")
        assert "Личный текст" not in str(row)
        return row

    comment = ["Комментарий покупателя"]
    assert "cause" not in event(comment, ["Личный текст"])
    headers = comment + ["Причина возврата"]
    row = event(headers, ["Личный текст", "  Не   подошёл размер  "])
    assert row["cause"] == "Не подошёл размер"
    for unsafe in ("Не указана", "—", "<b>Брак</b>", "Почта a@example.com",
                   "Телефон 1234567890", "Я" * 129, "https://example.com"):
        assert "cause" not in event(headers, ["Личный текст", unsafe])
