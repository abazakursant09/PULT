def forecast(sold, days, available_days, horizon=30) -> int | None:
    """Project units at the observed rate for a fully stocked period."""
    if any(type(n) is not int for n in (sold, days, available_days, horizon)):
        return None
    if sold < 0 or days < 7 or available_days != days or horizon <= 0:
        return None
    return (sold * horizon + days - 1) // days
