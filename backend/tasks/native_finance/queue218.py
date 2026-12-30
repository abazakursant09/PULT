"""Order scoped cases without treating unknown balances as zero."""


def queue(items):
    counts = dict(open=0, closed=0, hold=0, review=0)
    seen = set()
    opened, waiting, closed = [], [], []
    total = 0
    unknown = False
    for item in items:
        if not isinstance(item, dict) or item.get("status") not in ("open", "closed", "hold", "review"):
            raise ValueError("Invalid queue status")
        status = item["status"]
        case = item.get("case")
        if not isinstance(item.get("ref"), str) or (case is not None and not isinstance(case, str)):
            raise ValueError("Invalid queue identity")
        if case and case.strip():
            case = case.strip()
            if case in seen:
                raise ValueError("Duplicate case ID")
            seen.add(case)

        amount = item.get("outstanding")
        if amount is not None and (type(amount) is not int or amount < 0):
            raise ValueError("Invalid outstanding amount")
        counts[status] += 1
        if status == "open":
            opened.append(item)
            if amount is None:
                unknown = True
            else:
                total += amount
        elif status == "closed":
            if amount not in (0, None):
                raise ValueError("Closed case has an outstanding balance")
            closed.append(item)
        else:
            waiting.append(item)

    opened.sort(key=lambda row: -1 if row.get("outstanding") is None else row["outstanding"],
                reverse=True)
    if unknown or (not opened and (waiting or not closed)):
        total = None
    return dict(items=opened + waiting + closed, total=total, counts=counts)
