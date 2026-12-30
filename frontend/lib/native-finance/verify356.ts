import { model } from './model240'
import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import { normalize } from './normalize237'
import { price } from './price239'
import { scenarios } from './scenarios240'
import type { Context, Entry, Insight } from './types250'

type Decision = Pick<Insight, 'title' | 'detail' | 'action' | 'status'>

function hold(detail: string, action: string): Decision {
  return { title: 'Отложить изменение цены', status: 'hold', detail, action }
}

// The current point is a reference, not another historical observation.
function history({ points, shop, row }: Entry) {
  if (points.length < 2) return null
  const prior = points[points.length - 2], latest = points[points.length - 1]
  for (const [i, point] of [prior, latest].entries()) {
    const p = row.item.pair[i]
    if (point.period !== shop.periods[i] || point.qty !== p.qty || point.sales !== p.sales ||
        point.contribution !== (i ? row.after : row.before)) return null
  }
  let minimum = prior.qty
  try {
    for (const [i, point] of points.entries()) {
      if (!Number.isSafeInteger(point.qty) || point.qty < 1 ||
          !Number.isSafeInteger(point.sales) || point.sales < 1 || point.refunds !== 0 ||
          ('previous' in point && point.previous !== 0) || ('current' in point && point.current !== 0)) return null
      if (i) {
        const { beforeDays, afterDays } = normalize([points[i - 1].period, point.period], [])
        if (beforeDays !== afterDays) return null
      }
      if (i < points.length - 1) minimum = Math.min(minimum, point.qty)
    }
  } catch {
    return null
  }
  return { minimum, count: points.length - 1 }
}

function decide(entry: Entry): Decision {
  const { row, shop, outcomes } = entry
  const { item, cost, after, before } = row
  if (!row.ready || item.net !== false || item.direct || typeof cost !== 'bigint' || cost < 0n ||
      typeof after !== 'bigint' || typeof before !== 'bigint' || item.pair?.length !== 2 ||
      shop.partial?.rows.some(p => p.sku === item.sku) ||
      item.pair.some(p => !p || p.previous !== 0 || p.current !== 0 || p.refunds !== 0 ||
        ![p.sales, p.qty, p.fee, p.ads, p.delivery, p.other].every(n => Number.isSafeInteger(n) && n >= 0) ||
        !p.qty || p.sales <= p.fee)) {
    return hold('Нет чистой базы для расчёта цены.',
      'Сверьте выкупы без возвратов, полную выручку, комиссию и себестоимость за оба периода.')
  }
  const past = history(entry)
  if (!past) return hold('Нет сопоставимой истории выкупов.',
    'Сверьте два последних отчёта с журналом. Нужны равные периоды без пересечений и возвратов.')
  const [a, b] = item.pair
  const qty = BigInt(b.qty)
  const variable = BigInt(b.sales) - BigInt(b.fee) - BigInt(b.delivery) - cost * qty
  const fixed = BigInt(b.ads) + BigInt(b.other)
  if (variable - fixed !== after) return hold('Вклад не сходится с расходами за текущий период.',
    'Проверьте себестоимость единицы, комиссию, доставку, рекламу и прочие расходы.')
  const volume = 'Выкупы: ' + a.qty + ' → ' + b.qty + '. Минимум за прошлые периоды (' +
    past.count + '): ' + past.minimum + '. '
  const tests = outcomes.filter(o => o.kind === 'price')
  const last = tests[tests.length - 1]
  if (last && last.actual < 0n) return hold(volume + 'После прошлого изменения вклад снизился на ' +
    rub(-last.actual) + ' за ' + last.period + '. Причина не установлена.',
    'До повторного теста проверьте наличие товара, акции и изменение расходов.')

  const choice = price(row)
  if (!choice) {
    const low = round(variable * (qty - 1n), qty) - fixed
    return { title: after <= 0n || low <= 0n ? 'Не снижать цену' : 'Сохранить текущую цену',
      status: 'check', detail: volume + 'Вклад сейчас ' + rub(after) + ', при потере одного выкупа ' +
        rub(low) + ' при прежних расходах на единицу и фиксированных затратах.',
      action: after <= 0n || low <= 0n ? 'Не давайте скидку без расчёта выхода в плюс.'
        : 'Вклад на единицу не снизился. До скидки проверьте прирост выкупов на контрольной группе.' }
  }
  const candidate = model(row, choice)
  const test = candidate && scenarios(candidate)
  if (!test || test.threshold === null || test.lost === null) {
    return hold(volume + 'Не подтверждён минимальный объём для сохранения вклада.',
      'Сверьте переменные затраты и долю комиссии в выручке.')
  }
  const detail = volume + 'При цене ' + rub(test.model.target) + ' нужно от ' + test.threshold +
    ' выкупов для сохранения текущего вклада. При потере одного изменение вклада: ' + rub(test.low, true) + '.'
  if (test.lost < 1 || test.low <= 0n) return hold(detail,
    'Нет положительного запаса при потере одного выкупа. Сначала проверьте расходы, цену не снижайте.')
  if (past.minimum < test.threshold) return hold(detail,
    'Выкупы уже опускались ниже порога. Сверьте остатки и акции в слабом периоде.')
  return { title: 'Проверить цену ' + rub(test.model.target), status: 'model', detail,
    action: 'Проведите ограниченный тест при той же доле комиссии. Ниже ' + test.threshold +
      ' выкупов за такой же период верните прежнюю цену. Это не прогноз спроса.' }
}

export function verify356(ctx: Context): Insight[] {
  const key = ({ shop, row }: Entry) => JSON.stringify([shop.market, shop.id, row.item.sku])
  const counts = new Map<string, number>()
  for (const e of ctx.entries) counts.set(key(e), (counts.get(key(e)) ?? 0) + 1)
  const result: Insight[] = []
  for (const entry of ctx.entries) {
    const id = key(entry), count = counts.get(id)
    if (!count) continue
    counts.delete(id)
    const decision = count === 1 ? decide(entry) :
      hold('Несколько расчётов цены одного SKU.', 'Сверьте дубли и единицу измерения в магазине.')
    result.push({ ...decision, group: 'Разбор', store: entry.shop.id, sku: entry.row.item.sku, amount: null })
  }
  return result
}
