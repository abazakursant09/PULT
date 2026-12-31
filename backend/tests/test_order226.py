from decimal import Decimal
from io import BytesIO
from xml.etree import ElementTree as ET
from zipfile import ZipFile

import pytest

from tasks.native_finance.order226 import order
from tasks.native_finance.xlsx import read_xlsx


ROW = dict(article="00045", sku="00012345678901234567", unit="шт.", qty=3,
           price=1005, ref="Заявка № 42")


def test_read_draft_and_exact_totals():
    raw = order("Тест & Ко", [ROW, dict(ROW, qty=2, price=1)])
    sheet, = read_xlsx(raw)
    rows = dict(sheet.rows)
    assert "черновик" in rows[1][1]
    assert rows[2][2] == "Тест & Ко"
    assert rows[3][5] == "Цена, ₽"
    assert rows[4] == {1: ROW["article"], 2: ROW["sku"], 3: "шт.", 4: Decimal(3),
                       5: Decimal("10.05"), 6: Decimal("30.15"), 7: ROW["ref"]}
    assert rows[5][6] == Decimal("0.02")
    assert rows[6][6] == Decimal("30.17")


def test_only_visible_literal_cells_and_public_fields():
    text = '=HYPERLINK("x")</t><f>1</f>'
    raw = order("+Тест", [dict(ROW, article=text, sku="-001", ref="@abc",
                               margin="PRIVATE", other_suppliers=["SECRET"])])
    with ZipFile(BytesIO(raw)) as parts:
        assert set(parts.namelist()) == {
            "[Content_Types].xml", "_rels/.rels", "xl/workbook.xml",
            "xl/_rels/workbook.xml.rels", "xl/styles.xml", "xl/worksheets/sheet1.xml",
        }
        for part in parts.namelist():
            content = parts.read(part)
            assert not any(word in content for word in (b"PRIVATE", b"SECRET", b"External", b"hidden"))
            root = ET.fromstring(content)
            assert not root.findall(".//{*}f")
        sheet = ET.fromstring(parts.read("xl/worksheets/sheet1.xml"))
        for address in ("B2", "A4", "B4", "G4"):
            assert sheet.find(f".//{{*}}c[@r='{address}']").get("t") == "inlineStr"
    assert dict(read_xlsx(raw)[0].rows)[4][1] == text


@pytest.mark.parametrize("changes", [
    dict(supplier="Чужой"), dict(qty=True), dict(qty=0), dict(price=1.2),
    dict(price=-1), dict(price=10**15), dict(ref="bad\x00"), dict(sku=None),
])
def test_invalid_draft(changes):
    with pytest.raises(ValueError):
        order("Тест", [dict(ROW, **changes)])
