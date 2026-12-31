"""Local-only planning over previously reviewed supply snapshots, never an upload route."""
from datetime import date, timedelta
from hashlib import sha256
from statistics import median

from .native_intake import build_configured_intake_preview
from .supply_review import Offer, allocate

SHORT = {"wildberries": "wb", "ozon": "ozon", "yandex": "ym"}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def forecast(weeks, cutoff):
    require(isinstance(weeks, list) and 4 <= len(weeks) <= 52,
            "Нужны минимум четыре полные недели продаж.")
    history = []
    for offset, week in enumerate(reversed(weeks)):
        require(week["end"] == (cutoff - timedelta(days=7*offset)).isoformat()
                and week["availableDays"] == 7 and week["comparable"] is True,
                "Нужны последовательные сопоставимые недели без дефицита.")
        require(type(week["units"]) is int and 0 <= week["units"] <= 10**8,
                "Проверьте количество выкупов за неделю.")
        history.insert(0, week["units"])
    # Out-of-sample, one step at a time: never train on the week being scored.
    errors = [abs(history[i] - median(history[i-3:i])) for i in range(3,len(history))]
    return dict(history=history, expected=median(history[-3:]),
                errors=errors, lastError=errors[-1], worstError=max(errors))


def scope(market, store, files, periods):
    return market, store, tuple(sorted(periods)), tuple(sorted({sha256(f).hexdigest() for f in files}))


def plan(snapshots, funds):
    cutoff = date.fromisoformat(funds["asOf"])
    offers, rows, seen, groups = [], [], set(), {}
    require(bool(snapshots) and bool(funds["owner"].strip()), "Подтвердите владельца и магазины.")
    require(set(snapshots) == set(funds["stores"].items()), "Состав магазинов изменился.")
    for (market, store), snapshot in sorted(snapshots.items()):
        require(snapshot["owner"] == funds["owner"] and snapshot["asOf"] == cutoff.isoformat()
                and tuple(snapshot["scope"][:2]) == (market, store)
                and max(p.split("/")[1] for p in snapshot["scope"][2]) == cutoff.isoformat(),
                "Сверьте владельца, магазин и дату остатков с концом отчёта.")
        require(bool(snapshot["rows"]), "Нужны остатки и история выкупов по SKU.")
        for item in snapshot["rows"]:
            sku, local = item["sku"],item["localSku"]
            require(local.strip() and (market,local) not in seen and item["mappingVerified"] is True,
                    "Подтвердите однозначное соответствие SKU.")
            seen.add((market,local))
            require(item["group"].strip() and groups.setdefault(sku,item["group"])==item["group"],
                    "Сверьте товарные группы общего SKU.")
            require(all(type(item[x]) is int and item[x]>=0 for x in ("available","inbound"))
                    and item["arrivalVerified"] is True,
                    "Нужны остаток и подтверждённое поступление к началу недели.")
            f = forecast(item["weeks"],cutoff)
            need = max(0, f["expected"]-item["available"]-item["inbound"])
            offer = Offer(SHORT[market],sku,item["pack"],item["minimum"],need,item["unit"],
                          item["margin"],item["fixed"],item["source"])
            offers.append(offer)
            rows.append(dict(market=offer.market,sku=sku,localSku=local,group=item["group"],
                             available=item["available"],inbound=item["inbound"],need=need,
                             pack=offer.pack,minimum=offer.minimum,source=offer.evidence,**f))
    require(len(rows)<=1000, "Проверьте размер набора.")
    result=allocate(offers,funds["inventory"],funds["budget"],funds["reserve"])
    for row,o in zip(rows,offers,strict=True):
        entry=result["plan"].get((o.market,o.sku))
        qty=entry["units"] if entry else 0
        if entry:
            reason="Сверьте дату прихода и подтвердите партию."
        elif not o.demand:
            reason="Остаток и поставки покрывают оценку спроса."
        elif o.demand//o.pack*o.pack < o.minimum:
            reason="Потребность меньше минимальной партии с учётом упаковки."
        elif o.margin*o.demand <= o.fixed:
            reason="Вклад не покрывает выезд."
        else:
            reason="Проверьте свободный запас, бюджет и стоимость выезда."
        row.update(qty=qty,spend=str(entry["spend"] if entry else 0),
                   effect=str(entry["effect"] if entry else 0),reason=reason)
    return dict(rows=rows,asOf=cutoff.isoformat(),budget=str(funds["budget"]),
                reserve=str(result["reserve"]),free=str(result["unallocated"]),
                effect=str(result["effect"]),
                remaining={sku:result["remaining"][sku] for sku in groups})


def reviewed_portfolio(bundles, snapshots, funds):
    """Call from the isolated runner only. Snapshots belong to the trusted host, not the browser."""
    results, matched = {}, {}
    for market,store,files,periods,path in bundles:
        require(market not in results, "Повтор площадки в одном плане.")
        view=build_configured_intake_preview(market,store,files,periods,reviewed_path=path)
        results[market]=view
        key=scope(market,store,files,view["intake"]["periods"])
        snap=snapshots.get((market,store))
        if (snap and snap.get("scope")==key
                and all(d["status"] in ("accepted","duplicate") for d in view["documentReview"]["documents"])
                and not any((view.get(k) or {}).get("conflict") for k in ("logisticsGrowth","adReview","promoFunding"))):
            matched[market,store]=snap
    try:
        require(len(results)==len(matched),"Подтвердите остатки, условия и связь с текущими XLSX.")
        decision=plan(matched,funds)
    except (KeyError,AttributeError,TypeError,IndexError,OverflowError,ValueError) as exc:
        decision={"hold":str(exc) if type(exc) is ValueError and str(exc).startswith(("Нужны","Проверьте","Подтвердите","Сверьте","Состав","Не подтверждён")) else "Проверьте комплект данных для планирования."}
    return {k:{**v,"ownerPlan":decision} for k,v in results.items()}


def _read_snapshot(filename, registry_path, key, current):
    import json
    from pathlib import Path
    from datetime import datetime, timezone
    from .provenance import ReviewedExports

    def unique(pairs):
        require(len(dict(pairs)) == len(pairs), "duplicate")
        return dict(pairs)

    path = Path(filename)
    require(path.is_absolute() and path.is_file() and Path(registry_path).is_absolute(), "path")
    with path.open("rb") as f:
        raw = f.read(2_000_001)
    require(len(raw)<=2_000_000, "size")
    doc = json.loads(raw, object_pairs_hook=unique)
    require(doc["version"] == 1 and datetime.fromisoformat(doc["expires"]) > datetime.now(timezone.utc), "expired")
    require(1 <= len(doc["shops"]) <= 3, "shops")
    register = ReviewedExports.from_local_file(registry_path)
    snapshots, bindings = {}, {}
    for item in doc["shops"]:
        market, store, periods, hashes = item["scope"]
        require(market in SHORT and isinstance(item["id"],str) and item["id"] not in bindings, "id")
        require((market,store) not in snapshots and register.covers(market, store, periods, hashes), "receipt")
        bindings[item["id"]] = market,store
        snapshots[market,store] = item
        if item["id"] == key:
            require((market,store,tuple(periods),tuple(hashes)) == current, "scope")
    require(key in bindings, "store")
    return bindings, snapshots, doc["funds"]


async def attach_plan(result, files, key, market, store, filename, registry_path, owned):
    from fastapi import HTTPException
    from starlette.concurrency import run_in_threadpool
    result["ownerPlan"]={"hold":"Сверьте права на магазины, состав отчётов и срок действия складских данных."}
    try:
        docs=result["documentReview"]["documents"]
        require(any(d["status"]=="accepted" for d in docs) and
                all(d["status"] in ("accepted","duplicate") for d in docs), "documents")
        require(not any((result.get(k) or {}).get("conflict") for k in ("adReview","logisticsGrowth","promoFunding")), "conflict")
        current=scope(market,store,files,result["intake"]["periods"])
        bindings,snapshots,funds=await run_in_threadpool(_read_snapshot,filename,registry_path,key,current)
        for internal,expected in bindings.items():
            active,_=await owned(internal)
            require((active.marketplace,active.external_store_id)==expected,"binding")
        snapshot = snapshots[market,store]
        if (snapshot.get("owner")==funds["owner"] and "supplements" in snapshot
                and snapshot.get("asOf")==funds.get("asOf")==current[2][-1].split('/')[-1]
                and funds.get("stores",{}).get(market)==store):
            from .owner_watch import verified
            from .owner_profit import project as profit_projection
            basis = await run_in_threadpool(profit_projection, current, funds["owner"], snapshot["supplements"])
            if basis:
                result["profitBasis"] = basis
            metrics=await run_in_threadpool(verified,current,funds["owner"],snapshot["supplements"])
            if metrics:
                result["reviewedMetrics"]=metrics
        result["ownerPlan"]=await run_in_threadpool(plan,snapshots,funds)
        if "supplements" in snapshot:
            from .pilot_report import supplement_sections
            try:
                sections = await run_in_threadpool(supplement_sections, result, current,
                                                   funds["owner"], snapshot, snapshot["supplements"])
                if "evidence" in snapshot["supplements"]:
                    from .verified_offers import project
                    result.update(await run_in_threadpool(project, current, funds["owner"], snapshot["supplements"]))
                if any(k in snapshot["supplements"] for k in ("cycles","allocation")):
                    from .promo_cycle import cycle
                    result.update(await run_in_threadpool(cycle,snapshots,funds["owner"],(market,store)))
            except (ValueError,TypeError,KeyError,AttributeError,IndexError,ArithmeticError,RecursionError):
                sections = [dict(key="review", title="Дополнительные расчёты",
                                 action="Проверьте состав и формат подтверждённых данных.", lines=[])]
            result["pilotSections"] = [dict(s,key="pilot-"+s["key"]) for s in sections]
    except (HTTPException,OSError,ValueError,TypeError,KeyError,AttributeError,IndexError,OverflowError,RecursionError):
        return
