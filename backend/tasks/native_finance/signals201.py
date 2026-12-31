"""Store-scoped signals from accepted workbooks only."""
from . import native201, demand201, shortage201, supply201, batches201, agenda201
from .insights200 import run_checks


def project(market, store, books, preview, positions=None, stocks=None):
    signals = run_checks(market, store, books, preview, positions, (
        ('native', native201, 'Сверьте расходы за два периода по одному магазину.'),
        ('demand', demand201, 'Нужны продажи по товарам за сопоставимые периоды.'),
        ('shortage', shortage201, 'Нужны актуальные остатки и продажи по товарам.'),
        ('supply', supply201, 'Сверьте остатки и поставки по складам.'),
        ('batches', batches201, 'Не удалось связать продажи с поставкой.'),
    ))
    if stocks:
        from .inventory202 import checks
        signals.update(checks(market, books, preview, stocks))
    # Agenda uses the references already mapped to original upload positions.
    signals.update(run_checks(market, store, books, {**preview, 'signals': signals}, None, (
        ('agenda', agenda201, 'Проверьте полноту отчётов для выбранного магазина.'),
    )))
    from .portfolio204 import build
    portfolio = build(market, books, preview, stocks)
    if portfolio:
        from .actions215 import extract
        portfolio['actions215'] = extract(market, store, books, preview, positions)
        signals['portfolio'] = portfolio
    return signals
