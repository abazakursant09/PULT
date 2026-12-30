"""Read-only projection of journal209 for one trusted channel and store."""
import json

from .track208 import track


def results(db, channel, market, store) -> list[dict]:
    if market not in ("wildberries", "ozon", "yandex"):
        return []
    if not all(isinstance(v, str) and v and v == v.strip() for v in (channel, store)):
        return []
    if db.execute("""SELECT 1 FROM main.sqlite_master
                     WHERE type='table' AND name='journal209'""").fetchone() is None:
        return []

    output = []
    for sku, batch, frozen, facts in db.execute(
        """SELECT sku, batch, recommendation, facts FROM main.journal209
           WHERE channel = ? COLLATE BINARY ORDER BY sku, batch""", (channel,)
    ):
        try:
            plan = json.loads(frozen)
        except (ValueError, TypeError, RecursionError):
            continue  # Cannot prove which store owns this row.
        if not isinstance(plan, dict) or plan.get("market") != market or plan.get("store") != store:
            continue
        if plan.get("sku") != sku or plan.get("batch") != batch:
            outcome = dict(status="hold", reason="journal_mismatch")
        else:
            try:
                history = json.loads(facts)
            except (ValueError, TypeError, RecursionError):
                history = None
            outcome = (track(plan, history) if isinstance(history, list)
                       else dict(status="hold", reason="invalid_history"))
        output.append(dict(sku=sku, batch=batch, status=outcome["status"],
                           forecast=outcome.get("forecast"), net=outcome.get("net"),
                           variance=outcome.get("variance"), reason=outcome.get("reason")))
    return output
