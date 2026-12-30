"""Rolling out-of-sample comparison on accepted XLSX sales and stock periods."""
from .season214 import season
from .demand214 import demand


def estimate(rows, days):
    span = sum(r['days'] for r in rows)
    return (2 * days * sum(r['sold'] for r in rows) + span) // (2 * span)


def evaluate(chain, records, peers):
    usable = []
    for row in reversed(chain):
        if row['days'] != row['availableDays']:
            break
        usable.append(row)
    usable.reverse()
    if len(usable) < 2:
        return None
    previous, current = usable[-2:]
    tests = []
    for i in range(3, len(usable)):
        target = usable[i]
        prior = usable[i-3:i]
        tests.append([abs(estimate(base, target['days']) - target['sold'])
                      for base in (prior[-1:], prior)])
    # Use trailing history unless the latest rate wins on at least three holdouts.
    errors = [sum(col) for col in zip(*tests)]
    recent = len(tests) >= 3 and errors[0] < errors[1]
    observed = [r for r in records if r['days']==r['availableDays'] and r['end']<=current['end']]
    month = season([{k:r[k] for k in ('start','end','sold')} for r in observed
                    if r['start'][5:7]==current['start'][5:7]])
    result = dict(before=estimate([previous],current['days']),sold=current['sold'],
                  periods=len(tests),errors=errors,model='recent' if recent else 'rolling',
                  next30=estimate(usable[-1:] if recent else usable[-3:],30),season=month)
    if peers and previous['days']==current['days']:
        result['context'] = demand(previous['sold'],current['sold'],*peers)
    return result


def controls(by_sku):
    # Only other continuously available SKUs observed in the exact same two windows.
    pairs = {}
    for sku, rows in by_sku.items():
        if len(rows)<2 or any(r['days']!=r['availableDays'] or type(r['sold']) is not int
                              or r['sold']<0 for r in rows[-2:]):
            continue
        key = tuple((r['start'],r['end']) for r in rows[-2:])
        sums = pairs.setdefault(key,[0,0,0])
        sums[0] += rows[-2]['sold']
        sums[1] += rows[-1]['sold']
        sums[2] += 1
    return pairs
