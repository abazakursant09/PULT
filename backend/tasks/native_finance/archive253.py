"""Read contiguous, overlapping profit snapshots without calculating costs."""
import json
from datetime import date


_FIELDS = ('qty', 'sales', 'refunds', 'fee', 'delivery', 'ads', 'other', 'previous', 'current')


def _text(value):
    return isinstance(value, str) and bool(value) and value.strip() == value


def _periods(window):
    periods = window.get('periods')
    if not isinstance(periods, list) or len(periods) != 2:
        return None
    spans = []
    for period in periods:
        if not isinstance(period, str) or period.count('/') != 1:
            return None
        try:
            start, end = map(date.fromisoformat, period.split('/'))
        except ValueError:
            return None
        if start > end or period != f'{start}/{end}':
            return None
        spans.append((start, end))
    (a, b), (c, d) = spans
    return periods if (c - b).days == 1 and b - a == d - c else None


def _valid(data):
    return (isinstance(data, dict)
            and all(type(data.get(k)) is int and abs(data[k]) <= 10**14 for k in _FIELDS)
            and min(data['qty'], data['previous'], data['current']) >= 0
            and data['current'] <= data['qty'])


def _index(window):
    basis = window.get('profitBasis')
    if not isinstance(basis, list) or window.get('partial'):
        return {}
    seen, valid = set(), {}
    for row in basis:
        if not isinstance(row, dict) or not _text(row.get('sku')):
            continue
        sku = row['sku']
        if sku in seen:
            valid.pop(sku, None)
            continue
        seen.add(sku)
        pair = row.get('pair')
        if (row.get('direct', False) is False and _text(row.get('unit'))
                and type(row.get('net')) is bool and isinstance(pair, list)
                and len(pair) == 2 and all(map(_valid, pair))):
            valid[sku] = (row['unit'], row['net'], pair)
    return valid


def series(db, channel, latest) -> dict:
    """Newest verified suffix per SKU, returned oldest first, including both endpoints."""
    if not _text(channel) or not isinstance(latest, dict) or not _periods(latest):
        return {}
    if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='trends_v1'").fetchone():
        return {}
    active = _index(latest)
    result = {}
    newer = None
    for period, revision, raw in db.execute(
            'SELECT period,revision,payload FROM trends_v1 WHERE channel=? ORDER BY period DESC LIMIT 52',
            (channel,)):
        if not active:
            break
        try:
            window = json.loads(raw)
        except (ValueError, TypeError):
            break
        periods = _periods(window) if isinstance(window, dict) else None
        if not periods or periods[1] != period:
            break
        if newer is None:
            if periods != latest['periods'] or latest.get('revision', revision) != revision:
                return {}
        else:
            if period != newer['periods'][0]:
                break
            left, right = window.get('checks'), newer.get('checks')
            if left is not None or right is not None:
                if not (isinstance(left, list) and isinstance(right, list)
                        and len(left) == len(right) == 2 and left[1] and left[1] == right[0]):
                    break

        index = _index(window)
        for sku in list(active):
            unit, net, pair = active[sku]
            prior = index.get(sku)
            if (not prior or prior[:2] != (unit, net)
                    or (prior[2] != pair if newer is None else prior[2][1] != pair[0])):
                del active[sku]
                continue
            active[sku] = prior
            points = result.setdefault(sku, [])
            for i in ((1, 0) if newer is None else (0,)):
                points.append(dict(period=periods[i], unit=unit, net=net, data=prior[2][i]))
        newer = window
    for points in result.values():
        points.reverse()
    return result
