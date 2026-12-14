"""Calendar range declarations only: never infer a report period from an operation."""
import re
from calendar import monthrange
from datetime import date

from .xlsx import ReportError


class PeriodConflict(ReportError):
    message = "Выбраны отчёты за разные периоды. Выберите отчёты за один и тот же период."


class PeriodUnclear(ReportError):
    message = "Не удалось сравнить указанные периоды отчётов. Проверьте даты в исходных файлах."


_LABEL = re.compile(r"^(?:период отчета|отчетный период|период|(?:календарный )?месяц отчета)(?=[:\s]|$)\s*:?\s*")
_DAY = r"(?:[0-9]{2}\.[0-9]{2}\.[0-9]{4}|[0-9]{4}-[0-9]{2}-[0-9]{2})"
_SPAN = re.compile(rf"(?:с\s+)?({_DAY})\s*(?:по|[-–—])\s*({_DAY})")


def _day(s):
    return date.fromisoformat("-".join(reversed(s.split("."))) if "." in s else s)


def span(text):
    """Canonical day bounds, or an empty sentinel for a present but unreadable range."""
    try:
        if match := _SPAN.fullmatch(text):
            start, end = map(_day, match.groups())
        elif re.fullmatch(r"[0-9]{4}-[0-9]{2}", text):
            start = _day(text + "-01")
            end = start.replace(day=monthrange(start.year, start.month)[1])
        else:
            return ""
        return start.isoformat() + "/" + end.isoformat() if start <= end else ""
    except ValueError:
        return ""


def declarations(lines):
    found = []
    for line in lines:
        line = " ".join(line.lower().replace("ё", "е").split())
        if label := _LABEL.match(line):
            body = re.sub(r"^по дате [а-я ]+?(?=\s+с\s+[0-9]|\s*:?\s*[0-9])\s*:?\s*", "", line[label.end():])
            found.append(span(body))
    return tuple(found)


def compare(values):
    if len(set(values) - {""}) > 1:
        raise PeriodConflict(PeriodConflict.message)
    if len(values) > 1 and "" in values:
        raise PeriodUnclear(PeriodUnclear.message)
