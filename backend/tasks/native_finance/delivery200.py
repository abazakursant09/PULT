"""Screen confirmed, netted delivery operations, not individual fee components."""
from collections import defaultdict
from dataclasses import dataclass


@dataclass(frozen=True)
class Delivery:
    market: str
    store: str
    period: str
    operation: str
    sku: str
    direction: str  # forward / reverse, normalized by the source adapter
    route: str
    tariff: str  # service, billing band and tariff version
    units: int
    cents: int
    refs: tuple[tuple[str, str, int], ...]  # workbook, sheet, one-based row
    confirmed: bool = False  # complete net charge including corrections


def _text(value):
    return isinstance(value, str) and bool(value.strip())


def _valid_ref(ref):
    return (isinstance(ref, tuple) and len(ref) == 3 and _text(ref[0])
            and _text(ref[1]) and type(ref[2]) is int and ref[2] > 0)


def expensive_deliveries(rows):
    """Flag >=50% above the upper median of at least five *other* deliveries.

    Compare only the upper tail, strictly above the peers' upper quartile.
    No fractional kopecks, estimated losses or extrapolation to other orders.
    """
    seen, disputed, sources = {}, set(), {}
    for row in rows:
        key = (row.market, row.store, row.operation, row.direction)
        if key in seen and seen[key] != row:
            disputed.add(key)
        seen[key] = row
        if not isinstance(row.refs, tuple) or not row.refs:
            disputed.add(key)
            continue
        for ref in row.refs:
            if not _valid_ref(ref):
                disputed.add(key)
                continue
            owner = sources.setdefault((row.market, row.store, ref), key)
            if owner != key:
                disputed.update((owner, key))

    groups = defaultdict(list)
    for key, row in seen.items():
        group = (row.market, row.store, row.period, row.sku, row.direction,
                 row.route, row.tariff)
        if (key in disputed or row.confirmed is not True or not _text(row.operation)
                or not all(map(_text, group)) or row.direction not in ('forward', 'reverse')
                or type(row.units) is not int or row.units <= 0
                or type(row.cents) is not int or row.cents <= 0):
            continue
        groups[group + (row.units,)].append(row)

    flags = []
    for group, sample in groups.items():
        peers = len(sample) - 1
        if peers < 5:
            continue
        sample.sort(key=lambda r: (r.cents, r.operation))
        # A candidate strictly above Q3 cannot itself affect either order statistic.
        median = sample[peers // 2]
        upper = sample[(3 * peers - 1) // 4]
        for row in sample:
            if row.cents <= upper.cents or 2 * row.cents < 3 * median.cents:
                continue
            flags.append(dict(market=row.market, store=row.store, period=row.period,
                              sku=row.sku, operation=row.operation, direction=row.direction,
                              route=row.route, tariff=row.tariff, units=row.units,
                              cents=row.cents, refs=row.refs, peerCount=peers,
                              upperMedianCents=median.cents, medianRefs=median.refs,
                              upperQuartileRefs=upper.refs,
                              deviationCents=row.cents - median.cents,
                              action='Сверьте тариф и доплаты по строкам доставки. '
                                     'Отклонение не доказывает убыток или ошибку.'))
    return sorted(flags, key=lambda f: (-f['deviationCents'], f['market'], f['store'],
                                        f['operation'], f['direction']))
