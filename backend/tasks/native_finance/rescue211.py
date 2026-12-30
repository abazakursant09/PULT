"""Exact multiple-choice budget optimization. All amounts are integer kopecks."""

_MAX_OPTIONS = 1024
_MAX_STATES = 16384
_MAX_WORK = 300000


def rescue(budget, options) -> dict | None:
    """Maximize incremental net, then minimize spend. None means invalid or over limits."""
    if type(budget) is not int or budget < 0 or budget.bit_length() > 128:
        return None
    if not isinstance(options, list) or len(options) > _MAX_OPTIONS:
        return None
    groups, ids = {}, set()
    for row in options:
        if not isinstance(row, dict):
            return None
        key, target = row.get("id"), row.get("target")
        fee, net = row.get("fee"), row.get("net")
        if not all(isinstance(s, str) and 0 < len(s) <= 512 and s.strip() == s
                   for s in (key, target)):
            return None
        if key in ids or any(type(n) is not int or n.bit_length() > 128 for n in (fee, net)):
            return None
        ids.add(key)
        if fee < 0:
            return None
        if fee <= budget and net > 0:
            groups.setdefault(target, []).append((key, fee, net))

    ordered = sorted(ids)
    bits = {key: 1 << i for i, key in enumerate(ordered)}
    # spend -> (profit, selected IDs). Read only the previous target's states
    # during each expansion, including when several alternatives are free.
    states = {0: (0, 0)}
    work = 0
    for target in sorted(groups):
        work += len(states) * (1 + len(groups[target]))
        if work > _MAX_WORK:
            return None
        candidates = states.copy()
        for key, fee, net in groups[target]:
            for spent, (profit, mask) in states.items():
                total = spent + fee
                if total > budget:
                    continue
                score, selection = profit + net, mask | bits[key]
                prev = candidates.get(total)
                if prev is None or score > prev[0] or (score == prev[0] and selection < prev[1]):
                    candidates[total] = score, selection
                    if len(candidates) > _MAX_STATES:
                        return None
        # A cheaper state with at least the same profit dominates permanently.
        states = {}
        best = -1
        for spent in sorted(candidates):
            if candidates[spent][0] > best:
                states[spent] = candidates[spent]
                best = candidates[spent][0]
    spent = max(states)
    net, mask = states[spent]
    return dict(chosen=[key for key in ordered if mask & bits[key]], spent=spent, net=net)
