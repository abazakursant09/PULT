import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import type { Context, Entry, Insight } from './types250'
import type { ProfitPeriod } from './types'

const expenseKeys = ['fee', 'delivery', 'ads', 'other'] as const
const names = { fee: 'Комиссия', delivery: 'Логистика', ads: 'Реклама', other: 'Прочие расходы' }
const b = BigInt
const signed = (value: bigint) => rub(value, true)
const expenses = (p: ProfitPeriod) => expenseKeys.reduce((sum, key) => sum + b(p[key]), 0n)

function share(value: bigint, sales: number): string {
  const rate = round(value * 10000n, b(sales))
  return String(rate / 100n) + ',' + String(rate % 100n).padStart(2, '0') + '%'
}

function breakdown({ shop, row, points }: Entry): Insight[] {
  const { item, before, after, cost } = row
  const scope = { group: 'Разбор', store: shop.id, sku: item.sku }
  const cards: Insight[] = []
  function add(title: string, detail: string, action: string, amount: bigint | null = null,
    status: Insight['status'] = 'fact') {
    cards.push({ ...scope, title, detail, action, amount, status })
  }
  const periods = shop.periods.join(' → ')
  if (item.direct || item.pair?.length !== 2 || shop.periods.length !== 2 ||
      item.pair.some(p => ![p.sales, p.refunds, p.qty, p.current, p.previous, ...expenseKeys.map(k => p[k])]
        .every(Number.isSafeInteger) || p.qty < 0 || p.current < 0 || p.current > p.qty)) {
    add('Вклад по SKU не сверён', periods, 'Сверьте количество, продажи и расходы по SKU за два периода.', null, 'hold')
    return cards
  }
  const [x, y] = item.pair
  const delta = (key: keyof ProfitPeriod) => b(y[key]) - b(x[key])
  if (!row.ready || cost == null || cost < 0n) {
    add('Вклад по SKU не рассчитан', periods, 'Подтвердите себестоимость и полноту расходов по SKU.', null, 'hold')
  } else {
    const change = after - before
    add('Вклад по SKU: до и после', periods + ': ' + rub(before) + ' → ' + rub(after) +
      '. Изменение: ' + signed(change) + '. Это вклад, не чистая прибыль.',
      'Сверьте изменение с продажами и затратами ниже.', change)
    const prior = points.find(p => p.period === shop.periods[0])
    const oldCost = prior?.cost
    if (x.previous || y.previous || x.refunds > 0 || y.refunds > 0 || (item.net && (x.fee || y.fee))) {
      add('Сверка изменения вклада', 'Нельзя однозначно разделить компоненты.',
        'Проверьте периоды возвратов и не удержана ли комиссия в выручке.', null, 'hold')
    } else {
      const oldGoods = (oldCost ?? cost) * b(x.qty - x.current)
      const newGoods = cost * b(y.qty - y.current)
      const parts: [string, bigint][] = [
        ['Продажи', delta('sales')], ['Возвраты', delta('refunds')],
        ...expenseKeys.map((k): [string, bigint] => [names[k], -delta(k)]),
        ['Себестоимость', oldGoods - newGoods],
      ]
      const total = parts.reduce((n, [, v]) => n + v, 0n)
      const gap = change - total
      const detail = parts.filter(([, v]) => v !== 0n).map(([k, v]) => k + ': ' + signed(v)).join('; ')
      add('Сверка изменения вклада', (detail || 'Компоненты без изменений') + '. Сумма: ' + signed(total) +
        '. Расхождение: ' + signed(gap) + '.' +
        (oldCost == null ? ' Для обоих периодов взята текущая себестоимость единицы.' : ''),
        gap !== 0n ? 'Сверьте себестоимость обоих периодов и корректировки отчёта.' :
          oldCost == null ? 'Подтвердите прежнюю себестоимость по закупке.' : 'Не прибавляйте компоненты к изменению повторно.',
        gap, gap !== 0n ? 'check' : oldCost == null ? 'model' : 'fact')
    }
  }

  if (item.net || x.sales <= 0 || y.sales <= 0 || [x, y].some(p => expenseKeys.some(k => p[k] < 0))) {
    add('Комиссия и доля расходов', 'Нет сопоставимой валовой базы для долей.',
      'Сверьте положительные продажи до удержаний и выделите корректировки расходов.', null, 'hold')
  } else {
    const feeDelta = delta('fee')
    const effect = round(b(y.fee) * b(x.sales) - b(x.fee) * b(y.sales), b(x.sales))
    add('Разница по комиссии', rub(b(x.fee)) + ' → ' + rub(b(y.fee)) + ' (' + signed(feeDelta) + '). Доля: ' +
      share(b(x.fee), x.sales) + ' → ' + share(b(y.fee), y.sales) + '. При текущих продажах разница с прежней долей: ' +
      signed(effect) + '.', 'Сверьте базу начисления и возвраты. Разница не доказывает переплату.', feeDelta)
    add('Доля расходов в продажах', share(expenses(x), x.sales) + ' → ' + share(expenses(y), y.sales) +
      '. Сейчас ' + rub(expenses(y)) + ' из ' + rub(b(y.sales)) + ' до возвратов.',
      'Сверьте комиссию, логистику, рекламу и прочие расходы. Себестоимость в долю не входит.')
  }

  for (const key of expenseKeys) {
    if (y[key] <= 0) continue
    const matches = new Set(points.filter(p => p.period < shop.periods[1] && p[key] === y[key]).map(p => p.period))
    if (x[key] === y[key]) matches.add(shop.periods[0])
    if (matches.size) add('Повтор суммы: ' + names[key], rub(b(y[key])) + ' за ' + shop.periods[1] +
      ' и ранее. Предыдущих совпадений: ' + matches.size + '. Без ID операций совпадение не доказывает двойное списание.',
      'Сопоставьте ID, даты и основание начислений за ' + [...matches].sort().pop() + ' и текущий период.', null, 'check')
  }
  return cards
}

export function finance266(ctx: Context): Insight[] {
  const cards = ctx.entries.flatMap(breakdown)
  for (const shop of ctx.shops) {
    for (const line of shop.lines) {
      if (!/^(delivery|ads|fee|other|storage|logistics|commission|expense)(:|$)/.test(line.key) ||
          !Number.isSafeInteger(line.after) || line.after <= 0 || !Number.isSafeInteger(line.before) ||
          (line.before !== line.after && !(line.times >= 2))) continue
      cards.push({ group: 'Разбор', store: shop.id, status: 'check', amount: null,
        title: 'Повторяющиеся расходы: ' + line.title,
        detail: line.ref + ': ' + rub(b(line.before)) + ' → ' + rub(b(line.after)) +
          '. Повтор без ID не подтверждает двойное списание.',
        action: 'Сверьте ID операций, даты и акты. Не складывайте итог магазина со строками SKU.' })
    }
  }
  return cards
}
