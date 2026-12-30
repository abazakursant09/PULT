"""Project exact XLSX labels onto raw cells, retaining source line numbers."""

from decimal import Decimal


def _blank(value):
    return value is None or isinstance(value, str) and not value.strip()


def cells(sheet, columns) -> list[dict] | None:
    if not columns or "line" in columns or any(
        not isinstance(label, str) or _blank(label) for label in columns.values()
    ):
        raise ValueError("Invalid column specification")
    labels = set(columns.values())
    if len(labels) != len(columns):
        raise ValueError("Duplicate expected label")

    positions = None
    records = []
    seen = set()
    previous = 0
    for line, row in sheet.rows:
        if type(line) is not int or line <= previous or not isinstance(row, dict):
            raise ValueError("Invalid worksheet row")
        previous = line
        if all(_blank(value) for value in row.values()):
            continue
        matches = [(v, i) for i, v in row.items() if isinstance(v, str) and v in labels]
        indices = dict(matches)
        if len(indices) == len(labels):
            if positions is not None or len(matches) != len(labels):
                raise ValueError("Ambiguous header")
            positions = {name: indices[label] for name, label in columns.items()}
            continue
        if positions is None:
            continue
        values = tuple(row.get(i) for i in positions.values())
        if any(_blank(v) or v == "\x00" or not isinstance(v, (str, Decimal, int))
               or isinstance(v, bool) or isinstance(v, Decimal) and not v.is_finite()
               for v in values):
            raise ValueError("Incomplete or invalid data row")
        if values in seen:
            raise ValueError("Duplicate data row")
        seen.add(values)
        records.append(dict(zip(positions, values), line=line))
    return records if positions is not None else None
