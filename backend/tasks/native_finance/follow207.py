"""Replay a single plan's upload history. Revisions are r1, r2, ... or 1, 2, ..."""
import re

from .review206 import review


def follow(plan, actuals):
    """Return one current result, never the sum of successive snapshots."""
    if not isinstance(actuals, (list, tuple)) or not actuals:
        return {"status": "hold", "reason": "missing_actual"}
    versions = {}
    prefix = None
    for actual in actuals:
        result = review(plan, actual)
        if result is None:
            return {"status": "hold", "reason": "invalid_actual"}
        revision = actual["revision"]
        match = re.fullmatch(r"(r?)([1-9][0-9]{0,17})", revision)
        if not match or (prefix is not None and match[1] != prefix):
            return {"status": "hold", "reason": "invalid_revision"}
        prefix, number = match[1], int(match[2])
        if versions.setdefault(number, result) != result:
            return {"status": "hold", "reason": "conflict", "revision": revision}

    for expected, number in enumerate(sorted(versions), 1):
        if expected != number:
            return {"status": "hold", "reason": "gap", "missing": f"{prefix}{expected}"}

    latest = len(versions)
    if latest > 1 and versions[latest] != versions[latest - 1]:
        status = "corrected"
    else:
        status = "initial" if latest == 1 else "unchanged"
    return {"status": status, "revision": f"{prefix}{latest}",
            "repeats": len(actuals) - latest, **versions[latest]}
