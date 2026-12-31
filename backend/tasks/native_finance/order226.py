"""One supplier's internal purchase draft. No formulas, links or file I/O."""
from io import BytesIO
from xml.sax.saxutils import escape
from zipfile import ZIP_DEFLATED, ZipFile


_MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
_REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
_LIMIT = 999_999_999_999_999
_HEAD = ("Артикул", "SKU", "Ед. изм.", "Количество", "Цена, ₽", "Сумма, ₽", "Основание")


def _text(value):
    if (not isinstance(value, str) or not value.strip() or len(value) > 32767
            or not value.isprintable() or "￾" in value or "￿" in value):
        raise ValueError("Некорректное текстовое поле заказа.")
    return value


def _rub(amount):
    return f"{amount // 100}.{amount % 100:02d}"


def _row(number, values, style=0):
    cells = []
    for col, value in zip("ABCDEFG", values):
        if value is None:
            continue
        address = f"{col}{number}"
        if not style and col in "DEF":
            cells.append(f'<c r="{address}" s="{0 if col == "D" else 2}"><v>{value}</v></c>')
        else:
            cells.append(f'<c r="{address}" s="{style}" t="inlineStr"><is>'
                         f'<t xml:space="preserve">{escape(value)}</t></is></c>')
    return f'<row r="{number}">{"".join(cells)}</row>'


def _rels(*links):
    body = "".join(f'<Relationship Id="rId{i}" Type="{_REL}/{kind}" Target="{target}"/>'
                   for i, (kind, target) in enumerate(links, 1))
    return ('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            + body + '</Relationships>')


def order(supplier, rows) -> bytes:
    """Rows must already be scoped to the named supplier by the caller."""
    if not isinstance(rows, list) or not rows or len(rows) > 1_048_572:
        raise ValueError("Некорректное число строк заказа.")
    body = [_row(1, ["Внутренний черновик заказа"], 1),
            _row(2, ["Поставщик", _text(supplier)], 1), _row(3, _HEAD, 1)]
    total = 0
    for number, row in enumerate(rows, 4):
        if not isinstance(row, dict) or row.get("supplier", supplier) != supplier:
            raise ValueError("Строка не соответствует поставщику.")
        qty, price = row.get("qty"), row.get("price")
        if not (type(qty) is int and 0 < qty <= _LIMIT and type(price) is int
                and 0 <= price <= _LIMIT):
            raise ValueError("Проверьте количество и цену.")
        amount = qty * price
        total += amount
        if total > _LIMIT:
            raise ValueError("Сумма превышает точность Excel.")
        article, sku, unit, ref = (_text(row.get(k)) for k in ("article", "sku", "unit", "ref"))
        body.append(_row(number, [article, sku, unit, qty, _rub(price), _rub(amount), ref]))
    body.append(_row(len(rows) + 4, ["Итого, ₽", None, None, None, None, _rub(total)]))
    widths = "".join(f'<col min="{i}" max="{i}" width="{width}" customWidth="1"/>'
                     for i, width in enumerate((34, 32, 14, 19, 22, 22, 44), 1))
    sheet = (f'<worksheet xmlns="{_MAIN}"><sheetViews><sheetView workbookViewId="0">'
             '<pane ySplit="3" topLeftCell="A4" activePane="bottomLeft" state="frozen"/>'
             f'</sheetView></sheetViews><cols>{widths}</cols><sheetData>{"".join(body)}</sheetData>'
             '</worksheet>')
    output = BytesIO()
    with ZipFile(output, "w", ZIP_DEFLATED) as book:
        book.writestr("[Content_Types].xml", _TYPES)
        book.writestr("_rels/.rels", _rels(("officeDocument", "xl/workbook.xml")))
        book.writestr("xl/workbook.xml", f'<workbook xmlns="{_MAIN}" xmlns:r="{_REL}">'
                      '<sheets><sheet name="Заказ" sheetId="1" r:id="rId1"/></sheets></workbook>')
        book.writestr("xl/_rels/workbook.xml.rels", _rels(
            ("worksheet", "worksheets/sheet1.xml"), ("styles", "styles.xml")))
        book.writestr("xl/styles.xml", _STYLES)
        book.writestr("xl/worksheets/sheet1.xml", sheet)
    return output.getvalue()


_TYPES = """<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>"""

_STYLES = f"""<styleSheet xmlns="{_MAIN}">
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font>
<font><b/><color rgb="FF153955"/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
<borders count="1"><border/></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="3"><xf xfId="0" numFmtId="0" fontId="0" fillId="0" borderId="0"/>
<xf xfId="0" numFmtId="0" fontId="1" fillId="0" borderId="0" applyFont="1"/>
<xf xfId="0" numFmtId="4" fontId="0" fillId="0" borderId="0" applyNumberFormat="1"/></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>"""
