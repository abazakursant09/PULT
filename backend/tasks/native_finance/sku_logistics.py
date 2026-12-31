"""Operation-level logistics bridge. Unallocated charges never become SKU amounts."""
from collections import defaultdict
from dataclasses import dataclass
from decimal import Decimal

from .financial_rules import Z, money


@dataclass(frozen=True)
class Fee:
    sku: str
    identity: tuple
    direction: str
    expense: Decimal
    refs: tuple[str, ...]


def _amount(value):
    return Decimal("".join(value.removesuffix("₽").replace(",", ".").replace("−", "-").split()))


def project(basis, events, fees, blocked, next_file, *, unmatched=0):
    """Events are distinct, positively evidenced goods operations in the target period."""
    grouped = defaultdict(list)
    for fee in fees:
        grouped[fee.sku].append(fee)
    out = dict(period=basis["period"], rows=[], unmatched=unmatched,
               note="Только подтверждённая связь с товаром и операцией. Остаток после логистики — не прибыль: другие расходы и себестоимость не вычтены.",
               action=next_file)
    for goods in basis["rows"]:
        sku = goods["sku"]
        rows = grouped[sku]
        required = events.get(sku, set())
        covered = {(f.identity, f.direction) for f in rows}
        net = defaultdict(lambda: Z)
        for fee in rows:
            net[fee.identity, fee.direction] += fee.expense
        genuine = bool(rows and required and covered == required and all(v >= 0 for v in net.values())
                       and None not in blocked and sku not in blocked)
        if not rows and sku not in blocked and None not in blocked:
            continue
        before = _amount(goods["realization"])
        totals = {kind: sum((f.expense for f in rows if f.direction == kind), Z)
                  for kind in ("forward", "reverse")}
        after = before - sum(totals.values(), Z)
        refs = list(dict.fromkeys([ref for f in rows for ref in f.refs] + goods["refs"]))
        row = dict(sku=sku, refs=refs, status="partial", action=next_file)
        if rows:
            for kind, total in totals.items():
                # Missing direction is not zero unless every relevant operation is proved.
                if genuine or any(f.direction == kind for f in rows):
                    row[kind] = money(total)
        if genuine:
            drag = before - after
            status = ("crossed" if before > 0 >= after else "deeper" if before < 0 and drag > 0
                      else "reduced" if drag > 0 else "no-drop")
            focus = "reverse" if totals["reverse"] > totals["forward"] else "forward"
            source = next((f.refs[0] for f in rows if f.direction == focus and f.expense > Z), refs[0])
            action = ("Сверьте начисление обратной доставки и связанный возврат" if focus == "reverse"
                      else "Сверьте начисление прямой доставки и связанный выкуп")
            if drag <= Z:
                action = "Проверьте начисления и корректировки по связанным операциям"
            row.update(before=money(before), after=money(after), drag=money(drag), status=status,
                       action=f"{action}: {source}. В следующем сопоставимом отчёте сравните расход по этому SKU.",
                       basis=goods["realizationLabel"],
                       operations={kind: sum(direction == kind for _, direction in required)
                                   for kind in ("forward", "reverse")})
        out["rows"].append(row)
    order = {"crossed": 0, "deeper": 1, "reduced": 2, "no-drop": 3, "partial": 4}
    out["rows"].sort(key=lambda row: (order[row["status"]], -_amount(row["drag"]) if "drag" in row else Z, row["sku"]))
    return out
