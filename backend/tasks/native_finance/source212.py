"""Evaluate one confirmed transfer route; selection is the caller's responsibility."""
from datetime import date

from .move211 import move


def source(risk, route, extra) -> dict | None:
    if not isinstance(risk, dict) or not isinstance(route, dict):
        return None
    if route.get("confirmed") is not True or route.get("asof") != risk.get("asof"):
        return None
    donor, label = route.get("donor"), route.get("label")
    if any(not isinstance(s, str) or not s.strip() for s in (donor, label)):
        return None
    dates = (risk.get("asof"), route.get("eta"), risk.get("first"))
    try:
        asof, eta, first = map(date.fromisoformat, dates)
    except (TypeError, ValueError):
        return None
    if dates != (asof.isoformat(), eta.isoformat(), first.isoformat()) or not asof < eta <= first:
        return None
    result = move(risk.get("units"), extra, risk.get("gain"), route.get("donorGain"), route.get("fee"))
    if result is None:
        return None
    return dict(kind="move", donor=donor, label=label, fee=route["fee"], eta=route["eta"],
                donor_loss=result["qty"]*max(0,route["donorGain"]), **result)
