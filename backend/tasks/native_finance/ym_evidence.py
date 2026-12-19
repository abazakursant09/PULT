"""Shared YM report controls used by logistics and ads."""
import re

from . import yandex as ym
from .model import norm
from .xlsx import ReportError

_SERVICES = (
    ("ym_service_placement", "Размещение и комиссия",
     ("размещение товаров", "размещение товаров на витрине", "комиссия за продажу")),
    ("ym_service_logistics", "Логистика",
     ("доставка", "доставка покупателю", "средняя миля", "обработка заказа", "обратная логистика",
      "приёмка поставки", "приём излишков на складе")),
    ("ym_service_storage", "Хранение",
     ("хранение", "хранение товаров", "хранение невыкупов и возвратов", "платное хранение до 31.05.22",
      "платное хранение с 01.06.22", "платное хранение с 01.09.26")),
    ("ym_service_payments", "Приём и перевод платежей",
     ("приём платежа", "перевод платежа", "приём платежей", "перевод платежей", "приём и перевод платежей")),
    ("ym_service_promotion", "Продвижение", ("буст продаж", "буст показов")),
    ("ym_service_subscriptions", "Подписки", ("подписки",)),
)

_CATEGORY = {norm(name): key for key, _, names in _SERVICES for name in names}

def _cents(amount):
    cents = amount * 100
    if cents != cents.to_integral_value():
        raise ValueError("Сумма Маркета не выражается в целых копейках.")
    return str(int(cents))

_PERIOD = re.compile(r"[0-9]{4}-(?:0[1-9]|1[0-2])")

def _month(value):
    return isinstance(value, str) and _PERIOD.fullmatch(value) and not value.startswith("0000")

def _checked(report, sheets):
    try:
        return ym.parse_workbook(sheets) == report
    except ReportError:
        return False

def _controlled(pairs, form, period, store_id):
    return [(r, sheets) for r, sheets in pairs if r.format == form
            and r.external_store_id == store_id and r.scope == period]

def _reconciled(report):
    return report.reported_total is not None and report.reported_total == report.total

def _rubles(value):
    return f"{value:,.2f}".replace(",", " ").replace(".", ",") + " ₽"
