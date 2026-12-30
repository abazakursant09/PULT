import type { PulseShop } from './types'
import type { Insight } from './types250'
import type { Saved68 } from './input68'
import { formatDriverMoney as rub, roundDriverDivision as round } from './money'

type Section = { name: string; rows: Insight[] }
const group = 'Закупки'

function hold(detail: string): Insight[] {
  return [{ group, title: 'Оценка закупки отложена', status: 'hold', amount: null, detail,
    action: 'Сверьте в бюджете закупки магазин, SKU, количество и цену партии.' }]
}

export function value71(sections: Section[]): Insight[] {
  const picks = new Map<string, Saved68>()
  const stores = new Set<PulseShop['id']>()
  // Section 26 contains both selected lots and informational cards with repeated totals.
  for (const line of sections[26]?.rows ?? []) {
    const { pick } = line as Insight & { pick?: Saved68 }
    if (!pick || line.status !== 'model') continue
    const { store, sku, period, units, cost, spend, gain } = pick
    if (!store?.trim() || !sku?.trim() || !period?.trim() || line.store !== store || line.sku !== sku ||
        !Number.isSafeInteger(units) || units <= 0 || typeof cost !== 'bigint' || cost <= 0n ||
        typeof gain !== 'bigint' || spend !== cost * BigInt(units) ||
        (line.amount !== null && line.amount !== spend)) {
      return hold('Не сходятся данные выбранной партии.')
    }
    const key = JSON.stringify([store, sku])
    const prior = picks.get(key)
    if (prior && (prior.period !== period || prior.units !== units || prior.cost !== cost || prior.gain !== gain)) {
      return hold('В плане разные варианты одного товара в одном магазине.')
    }
    picks.set(key, pick)
    stores.add(store)
  }
  if (!picks.size) return hold('Нет выбранных партий с расчётом затрат и вклада.')

  let spend = 0n, gain = 0n, units = 0n
  let weakest: Saved68 | undefined
  for (const pick of picks.values()) {
    spend += pick.spend
    gain += pick.gain
    units += BigInt(pick.units)
    if (!weakest || pick.gain * weakest.spend < weakest.gain * pick.spend) weakest = pick
  }
  const perRuble = round(gain * 100n, spend)
  const risk = weakest!
  return [
    { group, status: 'model', title: 'Затраты и отдача закупки', amount: gain,
      detail: `Магазинов: ${stores.size}, позиций: ${picks.size}, всего ${units} шт. На товары — ${rub(spend)}. Вклад после себестоимости — ${rub(gain)} (${rub(perRuble)} на 1 ₽ закупки).`,
      action: 'Не вычитайте закупку повторно. Вклад не равен чистой прибыли или свободным деньгам.' },
    { group, status: gain > 0n ? 'model' : 'check', title: 'Порог дополнительных расходов', amount: null,
      detail: gain > 0n ? `При новых расходах на ${rub(gain)} вклад обнулится. Для положительного результата предел — ${rub(gain - 1n)}.`
        : 'Положительного вклада нет уже до дополнительных расходов.',
      action: 'Сверьте только неучтённые расходы на доставку, хранение и финансирование. Их суммы неизвестны.' },
    { group, store: risk.store, sku: risk.sku, status: 'check', title: 'Где отдача ниже всего', amount: null,
      detail: `${risk.period}: ${risk.units} шт. за ${rub(risk.spend)}, расчётный вклад ${rub(risk.gain)}. Повтор спроса не гарантирован.`,
      action: 'Проверьте остатки, спрос и дату выплаты. Сохраните резерв до оплаты.' },
  ]
}
