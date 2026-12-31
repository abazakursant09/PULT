"""Offline pilot only: input snapshots originate from the trusted operator, never from a browser."""
import hashlib
import json
import re
from .owner_plan import SHORT, scope, reviewed_portfolio


def fingerprint(binding):
    return hashlib.sha256(json.dumps(binding, separators=(',', ':')).encode()).hexdigest()


def record(db, owner, binding, view):
    """Only store minor units and identities, not filenames, receipts or source rows."""
    market, store, periods, hashes = binding
    growth = view.get("logisticsGrowth") or {}
    rows = growth.get("rows", [])
    line = growth.get("total") or (rows[0] if len(rows) == 1 else None)
    if not line or not line.get("refs") or not line.get("label") or growth.get("conflict"):
        return []
    raw = re.sub(r"\s", "", line["after"])
    if not re.fullmatch(r"\d{1,14},\d{2}₽", raw):
        return []
    value = int(raw[:-1].replace(",", ""))
    key = fingerprint([owner, market, store, periods, line["label"]])
    revision = fingerprint(binding)
    with db:
        db.execute("""CREATE TABLE IF NOT EXISTS changes (
            seq INTEGER PRIMARY KEY, channel TEXT, revision TEXT, cents INTEGER)""")
        db.execute("BEGIN IMMEDIATE")
        last = db.execute("SELECT revision,cents FROM changes WHERE channel=? ORDER BY seq DESC LIMIT 1",
                          (key,)).fetchone()
        if last and last[0] == revision and last[1] != value:
            raise ValueError("Разные итоги для одного комплекта")
        if not last or last[0] != revision:
            db.execute("INSERT INTO changes(channel,revision,cents) VALUES(?,?,?)",(key,revision,value))
        history = db.execute("SELECT cents FROM changes WHERE channel=? ORDER BY seq DESC LIMIT 8",
                             (key,)).fetchall()
    def money(n):
        return f"{'-' if n<0 else ''}{abs(n)//100},{abs(n)%100:02d} ₽"
    repeat = last and last[0] == revision
    detail = " → ".join(money(row[0]) for row in reversed(history))
    if repeat:
        detail += ". Повтор комплекта. Новых изменений нет."
    elif last:
        detail += ". Исправление отчёта, а не эффект действий продавца."
    else:
        detail += ". Первая версия. Сравнение с предыдущей загрузкой пока невозможно."
    return [dict(key="history", title="Что изменилось в отчёте",period=periods[-1],
                 action=line.get("action"), note="До восьми последних версий за те же периоды.",
                 lines=[dict(label=line["label"],amount=money(value-last[1]) if last and not repeat else "",
                             detail=detail,refs=line["refs"])])]


def reports(db, bundles, snapshots, funds, supplements):
    from . import pilot_margin, pilot_impact, pilot_capital
    views = reviewed_portfolio(bundles,snapshots,funds)
    for market, store, files, _, _ in bundles:
        view = views[market]
        if view["ownerPlan"].get("hold"):
            continue
        binding = scope(market,store,files,view["intake"]["periods"])
        owner = funds["owner"]
        extra = supplements.get((market,store),{})
        output = record(db,owner,binding,view)
        output.extend(supplement_sections(view,binding,owner,snapshots[market,store],extra))
        view["pilotSections"] = [dict(s,key="pilot-"+s["key"]) for s in output]
    return views


def supplement_sections(view, binding, owner, snapshot, extra):
    """Only trusted host snapshots matched to an admitted set of XLSX."""
    from . import pilot_margin, pilot_impact, pilot_capital
    market = binding[0]
    output = []
    valid = extra.get('owner') == owner and extra.get('binding') == fingerprint(binding)
    for key, module in [('margin',pilot_margin),('impact',pilot_impact),('capital',pilot_capital)]:
        payload = extra.get(key)
        matched = valid and isinstance(payload,dict) and bool(payload)
        if matched and key=='capital':
            terms = payload.get('terms') or {}
            matched = (payload.get('market') == SHORT[market]
                       and isinstance(terms, dict)
                       and all(isinstance(terms.get(row['sku']),dict)
                               and terms[row['sku']].get('margin') == row['margin']
                               for row in snapshot['rows']))
        if not matched:
            output.append(dict(key=key+"-missing", title={"margin":"Себестоимость","impact":"Расходы","capital":"Оборотные средства"}[key],
                action="Подтвердите источник для этого магазина, периода и комплекта отчётов.",lines=[]))
            continue
        for section in module.sections(view,extra[key]):
            section = dict(section)
            section['note'] = "Отдельный сценарий на дополнительных данных. Не складывать с итогами XLSX. " + (section.get("note") or "")
            output.append(section)
    return output
