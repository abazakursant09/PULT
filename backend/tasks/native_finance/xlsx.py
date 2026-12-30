"""Read the limited OOXML data needed by native report adapters; no Excel execution."""
from __future__ import annotations

import posixpath
import re
import zlib
from dataclasses import dataclass
from datetime import date, timedelta
from decimal import Decimal
from io import BytesIO
from typing import Literal
from xml.etree import ElementTree as ET
from zipfile import BadZipFile, ZipFile

Cell = str | Decimal | None
Row = dict[int, Cell]
_REF = re.compile(r"([A-Z]{1,3})([1-9][0-9]{0,6})\Z")
_NUMBER = re.compile(r"[+-]?[0-9]{1,24}(?:\.[0-9]{1,18})?(?:[eE][+-]?[0-9]{1,2})?\Z")
_XLSX_CONTENT = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"
_REL = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"
MAX_BYTES = 10 * 1024 * 1024
_MAX_EXPANDED = 24 * 1024 * 1024
_MAX_ROWS = 50_000
_MAX_CELLS = 325_000


class ReportError(ValueError):
    """Only fixed, user-facing messages; never carries input data."""


class ControlMismatch(ReportError):
    """A printed financial control exists but disagrees with its detail."""


@dataclass(frozen=True)
class Sheet:
    rows: tuple[tuple[int, Row], ...]
    date_epoch: Literal[1900, 1904] | None = None
    # Populated in memory by the reviewed local intake only. Never read from OOXML.
    reviewed_shop: str | None = None

    def source_date(self, value: Cell) -> str | None:
        """Return the date from a caller-identified date column, never infer from text."""
        if not isinstance(value, Decimal):
            return value
        if not value.is_finite():
            return None
        if self.date_epoch == 1900:
            if value < 1 or 60 <= value < 61:  # Excel's nonexistent 1900-02-29.
                return None
            origin = date(1899, 12, 31 if value < 60 else 30)
        elif self.date_epoch == 1904:
            if value < 0:
                return None
            origin = date(1904, 1, 1)
        else:
            return None
        if value >= (date.max - origin).days + 1:
            return None
        # A fraction is the time within that day; never round it to the next date.
        return (origin + timedelta(days=int(value))).isoformat()


def _workbook_epoch(book: ET.Element) -> Literal[1900, 1904] | None:
    props = book.findall("./{*}workbookPr")
    if len(props) > 1:
        return None
    flag = props[0].get("date1904", "0").strip() if props else "0"
    if flag in {"0", "false"}:
        return 1900
    if flag in {"1", "true"}:
        return 1904
    return None


def _xml(z: ZipFile, path: str) -> ET.Element:
    body = z.read(path)
    if b"\x00" in body or b"<!DOCTYPE" in body.upper() or b"<!ENTITY" in body.upper():
        raise ReportError("В книге обнаружено неподдерживаемое XML.")
    return ET.fromstring(body.decode("utf-8-sig"))


def _rich_text(node: ET.Element) -> str:
    return "".join((t.text or "") for t in (
        node.findall("./{*}t") + node.findall("./{*}r/{*}t")
    ))


def _col(ref: str, row: int) -> int:
    match = _REF.fullmatch(ref)
    if not match or int(match[2]) != row:
        raise ReportError("В книге обнаружен некорректный адрес ячейки.")
    result = 0
    for ch in match[1]:
        result = result * 26 + ord(ch) - ord("A") + 1
    if result > 256:
        raise ReportError("В книге слишком много колонок для сверки.")
    return result


def _target(target: str) -> str:
    path = target[1:] if target.startswith("/") else posixpath.join("xl", target)
    if not re.fullmatch(r"xl/worksheets/[A-Za-z0-9_.-]+\.xml", path) or ".." in path:
        raise ReportError("В книге обнаружена неподдерживаемая ссылка на лист.")
    return path


def _cell(c: ET.Element, strings: list[str]) -> Cell:
    kind = c.get("t", "n")
    item = next((e for e in c if e.tag == "v" or e.tag.endswith("}v")), None)
    value = item.text if item is not None else None
    if kind == "inlineStr":
        inline = c.find("./{*}is")
        return _rich_text(inline) if inline is not None else None
    if value is None and any(e.tag == "f" or e.tag.endswith("}f") for e in c):
        # A formula without a cached value is unknown, never a zero or an empty cell.
        return "\x00"
    if value is None:
        return None
    if kind == "s":
        if not value.isascii() or not value.isdecimal() or len(value) > 8:
            raise ReportError("В книге обнаружена некорректная ссылка на строку.")
        return strings[int(value)]
    if kind == "n" and _NUMBER.fullmatch(value):
        return Decimal(value)
    if kind in {"str", "d"}:
        return value
    # Keep errors and booleans distinguishable from blank monetary cells.
    return "\x00"


def _sheet_rows(z, path):
    parser = ET.XMLPullParser(events=("start", "end"))
    stack = []
    tail = b""
    with z.open(path) as src:
        while chunk := src.read(65536):
            probe = tail + chunk.upper()
            if b"\x00" in probe or b"<!DOCTYPE" in probe or b"<!ENTITY" in probe:
                raise ReportError("В книге обнаружено неподдерживаемое XML.")
            tail = probe[-12:]
            parser.feed(chunk)
            for event, elem in parser.read_events():
                if event == "start":
                    stack.append(elem.tag.rsplit("}", 1)[-1])
                    if len(stack)>64:
                        raise ReportError("Слишком сложная структура листа.")
                else:
                    if stack == ["worksheet", "sheetData", "row"]:
                        yield elem
                        elem.clear()
                    stack.pop()
    parser.close()


def read_xlsx(raw: bytes, *, local_large=False) -> tuple[Sheet, ...]:
    if not raw.startswith(b"PK\x03\x04") or len(raw) > MAX_BYTES:
        raise ReportError("Нужен исходный файл XLSX не больше 10 МБ.")
    try:
        with ZipFile(BytesIO(raw)) as z:
            parts = z.infolist()
            names = set(z.namelist())
            limit = 80*1024*1024 if local_large else _MAX_EXPANDED
            if (len(parts) > 220 or len(parts) != len(names)
                    or sum(p.file_size for p in parts) > limit
                    or sum(p.file_size for p in parts if not re.fullmatch(
                        r"xl/worksheets/[A-Za-z0-9_.-]+\.xml", p.filename)) > _MAX_EXPANDED):
                raise ReportError("Книга слишком большая или содержит повторяющиеся части.")
            if any(p.flag_bits & 1 for p in parts):
                raise ReportError("Защищённые паролем книги не поддерживаются.")
            types = _xml(z, "[Content_Types].xml")
            # OPC resolves a part-specific Override before the extension Default.
            # Ozon writes the workbook type as the Default for xml.
            overrides = [n.get("ContentType") for n in types.findall("./{*}Override")
                         if n.get("PartName") == "/xl/workbook.xml"]
            defaults = [n.get("ContentType") for n in types.findall("./{*}Default")
                        if n.get("Extension", "").lower() == "xml"]
            if (overrides or defaults) != [_XLSX_CONTENT]:
                raise ReportError("Поддерживаются только обычные файлы XLSX.")
            book = _xml(z, "xl/workbook.xml")
            date_epoch = _workbook_epoch(book)
            rel = _xml(z, "xl/_rels/workbook.xml.rels")
            links = {e.attrib["Id"]: e.attrib["Target"] for e in rel
                     if e.get("Type", "").endswith("/worksheet") and not e.get("TargetMode")}
            strings = [_rich_text(e) for e in _xml(z, "xl/sharedStrings.xml").findall("./{*}si")] \
                if "xl/sharedStrings.xml" in names else []
            refs = book.findall("./{*}sheets/{*}sheet")
            if not 1 <= len(refs) <= 24:
                raise ReportError("Книга содержит неподдерживаемое количество листов.")
            result = []
            seen = set()
            count = 0
            row_count = 0
            for ref in refs:
                path = _target(links[ref.attrib[_REL]])
                if path in seen:
                    raise ReportError("Один лист книги указан более одного раза.")
                seen.add(path)
                rows = []
                last = 0
                for el in _sheet_rows(z, path):
                    row_count += 1
                    r = int(el.get("r", last + 1))
                    if row_count > (80000 if local_large else _MAX_ROWS) or not last < r <= 1_048_576:
                        raise ReportError("Слишком много строк или нарушена структура листа.")
                    last = r
                    row = {}
                    prev_col = 0
                    for c in el.findall("./{*}c"):
                        count += 1
                        idx = _col(c.attrib["r"], r) if "r" in c.attrib else prev_col + 1
                        if idx > 256:
                            raise ReportError("В книге слишком много колонок для сверки.")
                        if count > (1200000 if local_large else _MAX_CELLS) or idx in row:
                            raise ReportError("Слишком много ячеек или нарушена структура листа.")
                        row[idx] = _cell(c, strings)
                        prev_col = idx
                    if any(v is not None for v in row.values()):
                        rows.append((r, row))
                result.append(Sheet(tuple(rows), date_epoch=date_epoch))
            return tuple(result)
    except ReportError:
        raise
    except (ValueError, KeyError, IndexError, BadZipFile, ET.ParseError, OSError, zlib.error,
            RuntimeError, NotImplementedError, OverflowError):
        raise ReportError("Не удалось прочитать структуру исходного файла XLSX.") from None
