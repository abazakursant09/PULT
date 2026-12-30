"""Compare a measured intervention with its planned net gain in kopecks."""
from .outcome212 import outcome


def compare(plan, actual) -> dict:
    result = outcome(plan, actual)
    if result["status"] != "ok":
        return dict(result, variance=None)
    forecast = plan.get("forecast")
    if type(forecast) is not int or forecast <= 0:
        return dict(status="hold", reason="invalid_forecast", net=None, variance=None)
    return dict(result, variance=result["net"] - forecast)
