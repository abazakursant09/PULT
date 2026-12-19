"""Synthetic XLSX -> bound preview -> money components, without guessed inputs."""

from decimal import Decimal

import pytest

from tasks.native_finance.report_preview import BindingError, build_report_preview
from test_native_finance_sku_basis_ozon import form
from test_native_finance_sku_basis_wb import MAIN, detail
from test_native_finance_sku_basis_ym import RETURN, _event, _orders, _pay, _position
from test_native_finance_sku_fixtures import wb_week


def _wb():
    start, end = "2026-02-23", "2026-03-01"
    return [wb_week("801", "7100", start, end, 1000.19, 0),
            detail("801", (start, end), MAIN, [("Продажа", 321, 1234.56, 3, "a"),
                                               ("Возврат", 321, 234.37, 1, "a")])]


def _ozon():
    items = [(86205, 1234.56, 234.37, 3, 1)]
    return [form(False, items), form(True, items)]


def _ym():
    return [_pay([_event("s1", "12.35"),
                  _event("r1", "-0.29", kind="Возврат", source=RETURN),
                  _event("d1", "1.53", source="Компенсация за скидку")], "13.59"),
            _orders(_position())]


def _cents(money):
    amount = "".join(money.split()).removesuffix("₽").replace("−", "-").replace(",", ".")
    cents = Decimal(amount) * 100
    assert cents == cents.to_integral_value()
    return int(cents)


@pytest.mark.parametrize("market,store,fixture,period,sku,expected", [
    ("wildberries", "7100", _wb, "2026-02-23/2026-03-01", "321", (123456, 23437, 100019)),
    ("ozon", "7100", _ozon, "2026-09", "86205", (123456, 23437, 100019)),
    ("yandex", "910703", _ym, "2026-05", "alpha", (1235, 29, 1206)),
])
def test_source_amounts_survive_bound_preview_to_the_kopeck(market, store, fixture, period, sku, expected):
    files = fixture()
    basis = build_report_preview(market, store, files)["skuBasis"]
    assert basis == build_report_preview(market, store, [*reversed(files), files[0]])["skuBasis"]
    assert basis["period"] == period
    row, = basis["rows"]
    assert row["sku"] == sku and row["refs"]
    values = tuple(_cents(v) for v in (row["realizationParts"]["sales"], row["realizationParts"]["returns"], row["realization"]))
    assert values == expected and values[0] - values[1] == values[2]
    assert "retainedUnits" not in row and "platformResult" not in row
    assert row["missing"]
    assert build_report_preview(market, store, files[:1])["skuBasis"]["rows"] == []
    with pytest.raises(BindingError):
        build_report_preview(market, "75312", files)
