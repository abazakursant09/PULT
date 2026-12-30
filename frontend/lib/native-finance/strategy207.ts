export function strategy(sold: number | null, days: number | null, extra: number | null): string {
  if (extra === null || !Number.isSafeInteger(extra) || extra < 0) {
    return 'Уточните количество лишних единиц товара. Срок распродажи неизвестен.'
  }
  if (extra === 0) return 'Излишка нет. Не снижайте цену только ради распродажи.'
  if (sold === null || !Number.isSafeInteger(sold) || sold < 0 ||
      days === null || !Number.isSafeInteger(days) || days <= 0) {
    return 'Уточните число проданных единиц и длительность периода. Срок распродажи неизвестен.'
  }
  if (sold === 0) {
    return 'Продаж за период нет. Срок не оценить — сначала проверьте наличие и показы товара.'
  }
  const units = BigInt(sold)
  const duration = (BigInt(extra) * BigInt(days) + units - BigInt(1)) / units
  return `При прежнем темпе излишек ${extra} шт. можно продать за ${duration} дн. Это ориентир, не гарантия. Перед скидкой сравните затраты на хранение за этот срок с потерей маржи.`
}
