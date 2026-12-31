"""Normalize a zero-based route selection without persisting it."""
from .freeze213 import _DATES, _KEY, _valid


def selection(plan, choices) -> dict | None:
    if not isinstance(plan, dict) or not isinstance(choices, list):
        return None
    index = plan.get("index")
    if type(index) is not int or not 0 <= index < len(choices):
        return None
    choice = choices[index]
    if not isinstance(choice, dict):
        return None

    kind = choice.get("kind")
    # Never infer a free transfer when donor loss is unknown.
    loss = 0 if kind == "fast" else choice.get("donor_loss", plan.get("donor_loss"))
    result = {key: plan.get(key) for key in _KEY + _DATES}
    result.update(decision=kind, forecast=choice.get("net"),
                  fee=choice.get("fee"), donor_loss=loss)
    return result if _valid(result) else None
