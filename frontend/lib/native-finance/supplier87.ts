import type { Econ82 } from './economy82'

function knownStock(value: Econ82['stock']): value is number {
  return value !== null && Number.isSafeInteger(value) && value >= 0
}

export function supplier87(p: {
  demand: number; days: number; stock: number; min: number; pack: number
  production: number; transit: number; cost: bigint; cash: bigint
}): { qty: number; spend: bigint; sales: number; missed: number; note: string } | string {
  if (!knownStock(p.stock) || ![p.demand, p.days, p.min, p.pack, p.production, p.transit]
    .every(n => Number.isSafeInteger(n) && n >= 0) || !p.days || !p.pack)
    return 'Сверьте спрос, остаток и сроки. Дни периода и размер упаковки должны быть положительными целыми.'
  if (typeof p.cost !== 'bigint' || p.cost <= 0n || typeof p.cash !== 'bigint' || p.cash < 0n)
    return 'Нужны положительная цена за штуку и неотрицательный бюджет в копейках.'

  const demand = BigInt(p.demand), days = BigInt(p.days), pack = BigInt(p.pack)
  const lead = BigInt(p.production) + BigInt(p.transit)
  const existing = Math.min(p.stock, p.demand)
  const need = demand - BigInt(existing)
  // Only whole sales fit after arrival. Existing stock serves demand first,
  // including any stock still available when the new batch arrives.
  const remaining = lead >= days ? 0n : demand * (days - lead) / days
  const sellable = need < remaining ? need : remaining
  const early = need - sellable
  const affordable = p.cash / p.cost
  const packed = (sellable < affordable ? sellable : affordable) / pack * pack
  const qty = packed >= BigInt(p.min) ? packed : 0n
  const sales = existing + Number(qty)
  const missed = p.demand - sales
  const decision = !need ? 'Остаток покрывает спрос.'
    : !sellable ? 'После поставки не останется спроса на целую единицу.'
    : !qty ? (affordable < sellable && (affordable < pack || affordable / pack * pack < BigInt(p.min))
      ? 'Бюджета не хватает на минимальный заказ в целых упаковках.'
      : 'Минимальный заказ в целых упаковках превышает потребность.')
    : 'Заказать ' + qty / pack + ' уп. по ' + pack + ' шт.'
  return { qty: Number(qty), spend: qty * p.cost, sales, missed,
    note: decision + ' При равномерном спросе сначала продаём остаток: ' + existing +
      ' шт. До поставки потеряно ' + early + ' шт. спроса, всего не покрыто ' + missed + ' шт.' }
}
