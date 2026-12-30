"""Stock coverage at the observed average daily sales rate."""


def turn(stock, sold, days):
    if type(stock) is not int or stock < 0:
        return dict(days=None, reason="Уточните доступный запас в целых единицах.")
    if type(sold) is not int or sold < 0:
        return dict(days=None, reason="Уточните количество проданных единиц за период.")
    if type(days) is not int or days <= 0:
        return dict(days=None, reason="Укажите число календарных дней периода продаж.")
    if sold == 0:
        return dict(days=None, reason="За период продаж не было. Срок покрытия не определён.")

    covered = stock * days // sold
    if stock == 0:
        return dict(days=0, reason="Доступного запаса нет.")
    if covered == 0:
        return dict(days=0, reason="При прежнем темпе продаж запаса хватит менее чем на день.")
    return dict(days=covered, reason=f"При прежнем темпе продаж запас покроет {covered} полных дн.")
