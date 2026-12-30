"""Synthetic report extensions: one retained position per campaign, two campaigns.
No inferred attribution from SKU, order number or amounts. No workbook I/O.
"""
from calendar import monthrange
from datetime import date
from decimal import Decimal

from . import ozon
from .campaign200 import compare_campaigns
from .campaign_contribution import Campaign, Charge, Position, SkuEvidence
from .financial_rules import money as rub
from .model import identifier, money, norm, single_header
from .sku_expense_reconciliation import ARTICLES, Control, Operation, Scope
from .xlsx import ReportError

# Explicit synthetic evidence columns, not a claim about native marketplace exports.
_COMMON = ("ID кампании", "SKU", "ID позиции выкупа", "ID операции")
_PROOF = ("Срез возвратов", "Выкуплено после возвратов", "Себестоимость остатка выкупов",
          "Общий лимит рекламы", "Контроль ID позиции", "Контроль реализации нетто",
          "Контроль расхода кампании")
_GROUPS = {"продвижение и реклама": "ads", "услуги доставки": "logistics",
           "вознаграждение ozon": "commission", "другие услуги": "other"}


def _hold(text):
    return dict(status="hold", lines=[text], refs=[])


def _records(sheet, store):
    hit = single_header(sheet, (ozon._ID, ozon._BOOKED, ozon._GROUP, ozon._KIND))
    if not hit:
        return None
    head, _ = hit
    header = sheet.rows[head][1]
    cols = {}
    required = (*_COMMON, *_PROOF, ozon._GROUP, ozon._KIND,
                *(f"{prefix} {label}" for label in ARTICLES.values()
                  for prefix in ("Контроль ID", "Контроль суммы")))
    for name in required:
        matches = [k for k, v in header.items() if norm(v) == norm(name)]
        if len(matches) != 1:
            raise ValueError(f"В начислениях нужна одна колонка «{name}».")
        cols[name] = matches[0]
    final, = [k for k, v in header.items() if norm(v) in ozon._FINAL]
    pre = sheet.rows[:head]
    ids = [[v for _, v in sorted(row.items()) if v not in (None, "")] for _, row in pre]
    if [[norm(v) for v in row] for row in ids if row and norm(row[0]) == "id магазина"] != [["id магазина", store]]:
        raise ValueError("Сверьте ID магазина в начислениях.")
    _, bounds = ozon._coverage(pre, monthly=False)
    if not bounds:
        raise ValueError("Нужны даты начала и окончания отчёта.")
    start, end = map(str, bounds)
    rows = {}
    total = Decimal(0)
    reported = None
    for line, row in sheet.rows[head + 1:]:
        if not any(v not in (None, "") for v in row.values()):
            continue
        if reported is not None:
            raise ValueError("После итога есть дополнительные строки.")
        amount = money(row.get(final))
        if not row.get(cols[ozon._GROUP]) and any(norm(v) in ozon._GRAND_TOTALS for v in row.values()):
            reported = amount
            continue
        fields = {k: row.get(i) for k, i in cols.items()}
        for name in _COMMON:
            if fields[name] in (None, ""):
                raise ValueError(f"Строка {line}: заполните «{name}».")
            fields[name] = identifier(fields[name])
        key = fields["ID операции"]
        if key in rows:
            if rows[key][:2] != (fields, amount):
                raise ValueError("Один ID операции содержит разные данные.")
            continue
        rows[key] = (fields, amount, f"Начисления Ozon {start} · стр. {line}")
        total += amount
    if reported != total or not rows:
        raise ValueError("Сверьте строку «Итого» с уникальными операциями начислений.")
    return start, end, rows


_EXTRA = (*_PROOF, *(f"{p} {name}" for name in ARTICLES.values()
                     for p in ("Контроль ID", "Контроль суммы")))
_WB = ("Номер отчёта", "Дата начала отчетного периода", "Дата окончания отчетного периода",
       "Тип отчёта", "ID магазина", "Валюта", "Тип документа", "Обоснование для оплаты",
       "Код номенклатуры", "К перечислению Продавцу за реализованный товар", "Удержания",
       "Виды логистики, штрафов и корректировок", "Номер операции", "Srid")
_YM = ("Информация о бизнесе/ID магазинов", "Информация об услуге/Услуга",
       "Информация об услуге/Дата оказания услуги", "Информация об услуге/Стоимость услуги",
       "Номер заказа", "Ваш SKU")


def _table(sheet, native, extra):
    # Native headers here include slashes (WB удержания/выплаты, YM section/field).
    # The shared single_header intentionally matches only the last segment.
    required = {norm(k) for k in native}
    hits = [i for i, (_, row) in enumerate(sheet.rows[:40])
            if required <= {norm(v) for v in row.values()}]
    if not hits:
        return None
    if len(hits) != 1:
        raise ValueError("В листе несколько таблиц начислений.")
    idx, cols = hits[0], {}
    header = sheet.rows[idx][1]
    for field in (*native, *extra):
        matches = [k for k, v in header.items() if norm(v) == norm(field)]
        if len(matches) != 1:
            raise ValueError(f"Нужна одна колонка «{field}» для связи кампании с выкупами.")
        cols[field] = matches[0]
    return idx, [(n, {k: row.get(i) for k, i in cols.items()})
                 for n, row in sheet.rows[idx + 1:] if any(v not in (None, "") for v in row.values())]


def _extended(market, store, start, end, entries, refs):
    results = []
    for cid, sku, pos, key, amount, spend, row, ref in entries:
        for field in _EXTRA:
            if row[field] in (None, ""):
                raise ValueError(f"{ref}: нет поля «{field}».")
        if amount <= 0 or spend <= 0 or identifier(row["Контроль ID позиции"]) != pos:
            raise ValueError("Сверьте ID выкупа, сумму после возвратов и рекламное списание.")
        scope = Scope(market, store, start + "/" + end, sku,
                      "net-commission" if market == "wildberries" else "gross")
        op = Operation(scope, key, "ads", spend, ref)
        results.append(_finish(scope, start, end, cid, pos, amount, row, ref,
                               [Charge(cid, None, op)], [ref]))
    return start, end, results, refs


def _wb_campaigns(books, store):
    from . import sku_basis_wb as wb
    summaries, details = wb._read_documents(books, store)
    if len(summaries) != 1 or summaries.keys() != details.keys():
        raise ValueError("Нужны сводка и детализация WB одного отчёта с ID кампании и Srid.")
    doc, = summaries
    start, end, kind, goods = summaries[doc]
    extra = ("ID кампании", *_EXTRA)
    table = _table(details[doc][1], _WB, extra)
    if not table:
        raise ValueError("В детализации нужны номер операции, SKU, Srid и ID кампании.")
    sales, ads = {}, {}
    for n, r in table[1]:
        ref = f"Детализация WB № {doc} · стр. {n}"
        if (identifier(r[_WB[0]]) != doc or str(r[_WB[1]]) != start or str(r[_WB[2]]) != end
                or norm(r[_WB[3]]) != kind or identifier(r[_WB[4]]) != store or norm(r[_WB[5]]) != "rub"):
            raise ValueError("Не совпадают реквизиты сводки WB и детализации.")
        link = (identifier(r["ID кампании"]), identifier(r[_WB[8]]), identifier(r["Srid"]))
        role = norm(r[_WB[7]])
        if role == "продажа" and norm(r[_WB[6]]) == role and r[_WB[10]] in (None, ""):
            if link in sales:
                raise ValueError("Повтор продажи по Srid.")
            sales[link] = money(r[_WB[9]]), ref, r
        elif (role == "удержание" and norm(r[_WB[11]]) == "вб.продвижение"
              and r[_WB[9]] in (None, "") and all(r[k] in (None, "") for k in _EXTRA)):
            if link in ads:
                raise ValueError("Повтор удержания по Srid.")
            ads[link] = identifier(r[_WB[12]]), money(r[_WB[10]]), ref
        else:
            raise ValueError("Нужна отдельная сверка прочих операций и возвратов WB.")
    if sales.keys() != ads.keys() or sum(x[0] for x in sales.values()) != goods:
        raise ValueError("Не сходятся перечисление WB или ID кампании, SKU и Srid продажи и удержания.")
    columns = ("Номер отчёта", "К перечислению за товар", "Прочие удержания/выплаты",
               "Итого к оплате", "Стоимость доставки", "Стоимость хранения",
               "Стоимость обработки товара", "Общая сумма штрафов")
    totals = [pair for sheets in books.values() for sheet in sheets
              if (summary := _table(sheet, columns, ())) for pair in summary[1]]
    spend = sum(x[1] for x in ads.values())
    if len(totals) != 1:
        raise ValueError("Нужны все контрольные статьи недельной сводки WB.")
    line, total = totals[0]
    if (identifier(total[columns[0]]) != doc or money(total[columns[1]]) != goods
            or money(total[columns[2]]) != spend or money(total[columns[3]]) != goods - spend
            or any(money(total[k]) != 0 for k in columns[4:])):
        raise ValueError("Статьи сводки WB не сходятся с продажами и рекламой.")
    entries = [(*link, ads[link][0], amount, ads[link][1], r, ref)
               for link, (amount, ref, r) in sales.items()]
    return _extended("wildberries", store, start, end, entries,
                     [f"Сводка WB № {doc} · стр. {line}", *(v[2] for v in ads.values())])


def _ym_campaigns(books, store):
    extra = ("ID кампании", "ID позиции выкупа", "ID операции", "Контроль номера заказа",
             "Реализация после возвратов", *_EXTRA)
    sheets = [s for group in books.values() for s in group]
    if len(sheets) != 1 or not (table := _table(sheets[0], _YM, extra)):
        raise ValueError("Нужен один лист услуг ЯМ с ID кампании и ID позиции выкупа.")
    idx, rows = table
    pre = [[v for _, v in sorted(row.items())] for _, row in sheets[0].rows[:idx]]
    months = [str(r[1]) for r in pre if len(r) == 2 and norm(r[0]) == "месяц отчета"]
    if len(months) != 1 or not {"без фильтров", "по дате оказания услуги"} <= {
            norm(r[0]) for r in pre if len(r) == 1}:
        raise ValueError("Нужен месяц отчёта ЯМ без фильтров по дате оказания услуги.")
    start = months[0] + "-01"
    day = date.fromisoformat(start)
    end = months[0] + "-" + str(monthrange(day.year, day.month)[1])
    entries, seen, total = [], set(), None
    for n, r in rows:
        ref = f"Услуги ЯМ {months[0]} · стр. {n}"
        if total is not None:
            raise ValueError("После итога ЯМ есть строки.")
        if norm(r[_YM[0]]) == "итого":
            total = money(r[_YM[3]])
            continue
        if (identifier(r[_YM[0]]) != store or norm(r[_YM[1]]) != "буст продаж"
                or not day <= date.fromisoformat(str(r[_YM[2]])) <= date.fromisoformat(end)):
            raise ValueError("Сверьте магазин, месяц и состав услуг ЯМ: поддержан только Буст продаж.")
        order = identifier(r[_YM[4]])
        if order in seen or order != identifier(r["Контроль номера заказа"]):
            raise ValueError("Номер заказа ЯМ повторяется или расходится с контролем.")
        seen.add(order)
        entries.append((identifier(r["ID кампании"]), identifier(r[_YM[5]]),
                        identifier(r["ID позиции выкупа"]), identifier(r["ID операции"]),
                        money(r["Реализация после возвратов"]), money(r[_YM[3]]), r, ref))
    if total is None or sum(e[5] for e in entries) != total:
        raise ValueError("Реклама ЯМ не сходится со строкой «Итого».")
    return _extended("yandex", store, start, end, entries, [ref])


def _campaign(store, start, end, cid, records):
    sales = [(r, a, ref) for r, a, ref in records
             if (norm(r[ozon._GROUP]), norm(r[ozon._KIND])) == ("продажи", "выручка")]
    if len(sales) != 1:
        raise ValueError("Нужна ровно одна строка выручки на кампанию с ID позиции выкупа.")
    sale, realized, ref = sales[0]
    for name in sale:
        if sale[name] in (None, ""):
            raise ValueError(f"{ref}: нет поля «{name}».")
    sku, pos = sale["SKU"], sale["ID позиции выкупа"]
    scope = Scope("ozon", store, start + "/" + end, sku, "gross")
    charges, refs = [], []
    for row, value, source in records:
        refs.append(source)
        if row["SKU"] != sku or row["ID позиции выкупа"] != pos:
            raise ValueError("SKU или ID позиции выкупа расходится с продажей.")
        if row is sale:
            continue
        if any(row[k] not in (None, "") for k in sale if k not in (*_COMMON, ozon._GROUP, ozon._KIND)):
            raise ValueError("Контрольные поля должны быть только на строке продажи.")
        group = norm(row[ozon._GROUP])
        if (group, norm(row[ozon._KIND])) == ("возвраты", "возврат выручки"):
            realized += value
            continue
        if group not in _GROUPS:
            raise ValueError("Нужна подтверждённая статья для каждой операции.")
        article = _GROUPS[group]
        op = Operation(scope, row["ID операции"], article, -value, source)
        charges.append(Charge(cid, None if article == "ads" else pos, op))
    return _finish(scope, start, end, cid, pos, realized, sale, ref, charges, refs)


def _finish(scope, start, end, cid, pos, realized, sale, ref, charges, refs):
    cutoff = str(sale["Срез возвратов"])
    if not end <= cutoff < str(date.today()):
        raise ValueError("Срез возвратов должен быть не раньше конца периода и до сегодняшнего дня.")
    units = identifier(sale["Выкуплено после возвратов"])
    if not units.isdecimal() or int(units) <= 0:
        raise ValueError("Нет подтверждённых выкупов после возвратов.")
    controls = []
    for article, name in ARTICLES.items():
        raw = identifier(sale["Контроль ID " + name])
        keys = frozenset() if raw == "нет" else frozenset(k.strip() for k in raw.split(";"))
        controls.append(Control(scope, article, keys, money(sale["Контроль суммы " + name]), ref))
    position = Position(scope, cid, pos, realized, int(units), cutoff, ref)
    evidence = SkuEvidence(scope, frozenset([identifier(sale["Контроль ID позиции"])]),
                           money(sale["Контроль реализации нетто"]), ref, (position,),
                           tuple(charges), tuple(controls))
    campaign = Campaign(cid, scope.market, scope.store, start, end, cutoff, money(sale["Контроль расхода кампании"]),
                        ref, frozenset([scope.sku]), (evidence,))
    cost = {(cid, scope, cutoff): (money(sale["Себестоимость остатка выкупов"]), ref)}
    return campaign, cost, money(sale["Общий лимит рекламы"]), refs


def _ozon_campaigns(books, store):
    sheets = [data for book in books.values() for sheet in book
              if (data := _records(sheet, store)) is not None]
    if len(sheets) != 1:
        raise ValueError("Для сравнения нужен один отчёт о начислениях Ozon с ID кампании за один период.")
    start, end, rows = sheets[0]
    groups = {}
    for record in rows.values():
        groups.setdefault(record[0]["ID кампании"], []).append(record)
    if len(groups) != 2:
        raise ValueError("Нужны два разных ID кампании за один период.")
    return start, end, [_campaign(store, start, end, cid, records)
                        for cid, records in groups.items()], []


def project(market, store, books, preview):
    adapter = {"ozon": _ozon_campaigns, "wildberries": _wb_campaigns, "yandex": _ym_campaigns}.get(market)
    if not adapter:
        return _hold("Неизвестная площадка.")
    try:
        start, end, parts, refs = adapter(books, store)
        if len(parts) != 2 or len({part[0].id for part in parts}) != 2:
            return _hold("Нужны два ID кампании, по одной позиции на каждую.")
        campaigns, costs, budgets = [], {}, set()
        for campaign, cost, budget, sources in parts:
            campaigns.append(campaign)
            costs.update(cost)
            budgets.add(budget)
            refs.extend(sources)
        if len(budgets) != 1:
            return _hold("Общий лимит рекламы различается между кампаниями.")
        budget = budgets.pop()
        result = compare_campaigns(*campaigns, costs, budget)
        if result["status"] != "verified":
            return _hold(result["reason"] + " Проверьте контрольные ID и суммы по статьям.")
        def fmt(cents):
            return rub(Decimal(cents) / 100)
        lines = [f"Начисления {start} — {end}, возвраты на {result['cutoff']}. Лимит {rub(budget)}."]
        for row in result["campaigns"]:
            limit = fmt(row["maxCPA"]) if row["maxCPA"] is not None else "убыток уже до рекламы"
            lines.append(f"Кампания {row['id']}: выкупов после возвратов {row['retained']}, "
                         f"реклама {fmt(row['spend'])}, за выкуп {fmt(row['actualCPA'])}, "
                         f"предел {limit}, вклад после рекламы и себестоимости {fmt(row['result'])}, "
                         f"лимит теста {fmt(row['testCap'])}.")
        lines.extend(["Предел за выкуп = вклад до рекламы / оставшиеся выкупы, округлено вниз.",
                      f"Резерв {fmt(result['reserve'])}. " + result["note"]])
        return dict(status="ok", lines=lines, refs=sorted(set(refs)))
    except (ReportError, ValueError, ArithmeticError, TypeError) as exc:
        return _hold(str(exc) if isinstance(exc, (ReportError, ValueError)) else
                     "Проверьте суммы, идентификаторы и даты начислений.")
