"""Only synthetic extensions to existing financial fixtures."""
from decimal import Decimal

import pytest

from test_native_finance_sku_fixtures import book
from test_owner_pulse import reports
from tasks.native_finance.funnel_bridge200 import project
from tasks.native_finance.xlsx import read_xlsx

_MARKETS = ("ozon", "wildberries", "yandex")
_COLUMNS = ["Воронка: " + name for name in (
    "когорта", "единица", "вложенность подтверждена", "Показы", "Переходы",
    "Корзина", "Заказы", "Выкупы")]
_SAMPLE = ["sample", "unique_users", "да", 120, 90, 30, 20, 15]


def _extend(raw, values, second=None):
    sheet, = read_xlsx(raw)
    first = min(min(row) for _, row in sheet.rows if row)
    width = max(max(row) for _, row in sheet.rows)
    rows = [[row.get(k) for k in range(first, width + 1)] for _, row in sheet.rows]
    head = next(i for i, row in enumerate(rows)
                if any(key in row for key in ("SKU", "Код номенклатуры", "Ваш SKU")))
    rows[head].extend(_COLUMNS)
    rows[head+1].extend(values)
    if second is not None:
        rows[head+2].extend(second)
    def cell(value):
        if isinstance(value, Decimal):
            return int(value) if value == int(value) else str(value)
        return value

    return book([[cell(value) for value in row] for row in rows])


def example(market) -> list[bytes]:
    files, _ = reports(market)
    return [*files[:-1], _extend(files[-1], _SAMPLE)]


def _run(market, files, store=None):
    return project(market, store or ("910703" if market == "yandex" else "7100"),
                   {raw: read_xlsx(raw) for raw in files}, {})


@pytest.mark.parametrize("market", _MARKETS)
def test_direct(market):
    files, _ = reports(market)
    plain = _run(market, files)
    assert plain["status"] == "hold" and "Показы" in plain["lines"][0]
    enriched = example(market)
    result = _run(market, enriched)
    assert result["status"] == "ok", result
    assert len(result["refs"]) == len(result["lines"]) == 1
    assert "строка" in result["refs"][0]
    assert "Корзина: 33,33%, отсев 60" in result["lines"][0]
    assert "Наибольший отсев: Корзина (60)" in result["lines"][0]
    assert _run(market, enriched + enriched) == result
    assert _run(market, enriched, "7111")["status"] == "hold"


def test_repeated_observation_and_conflict():
    files, _ = reports("ozon")
    duplicate = _extend(files[-1], _SAMPLE, _SAMPLE)
    assert _run("ozon", [duplicate]) == _run("ozon", [_extend(files[-1], _SAMPLE)])
    conflict = _extend(files[-1], _SAMPLE, [*_SAMPLE[:-1], 16])
    result = _run("ozon", [conflict])
    assert result["status"] == "hold" and len(result["refs"]) == 2
    assert _run("ozon", [_extend(f, _SAMPLE) for f in files])["status"] == "hold"


@pytest.mark.parametrize("index,value", [(2, "нет"), (1, "шт"), (5, None), (6, 31), (7, -1)])
def test_bad_row(index, value):
    values = list(_SAMPLE)
    values[index] = value
    raw = _extend(reports("ozon")[0][-1], values)
    assert _run("ozon", [raw])["status"] == "hold"
