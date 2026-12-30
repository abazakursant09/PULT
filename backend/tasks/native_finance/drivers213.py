def drivers(plan, actual, net) -> dict | None:
    """Explain net minus forecast in kopecks using the matched outcome212 control."""
    if type(net) is not int or any(
        type(plan.get(key)) is not int for key in ("forecast", "fee", "donor_loss")
    ):
        return None

    planned_margin = plan["forecast"] + plan["fee"] + plan["donor_loss"]
    actual_margin = actual["contribution"] - actual["baseline"]["contribution"]
    delta = dict(
        margin=actual_margin - planned_margin,
        expense=plan["fee"] - actual["expense"],
        donor=plan["donor_loss"] - actual["donor_loss"],
    )
    return delta if sum(delta.values()) == net - plan["forecast"] else None
