import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import { normalize } from './normalize237'
import type { Context, Entry, Insight } from './types250'

const abs = (x: bigint) => x < 0n ? -x : x

function forecast({ points, row, shop }: Entry): Insight {
  const hold = (detail: string, action: string): Insight => ({
    title: 'Прогноз вклада отложен', status: 'hold', amount: null, detail, action,
  })
  if (!row.ready || row.item.direct || row.cost == null) {
    return hold('Нет полного вклада по SKU.', 'Сверьте продажи, расходы и себестоимость единицы.')
  }
  if (points.length < 5) {
    return hold('Периодов: ' + points.length + ' из 5 для двух проверок.',
      'Добавьте последовательные отчёты равной длительности для этого SKU.')
  }
  const last = points[points.length - 1]
  if (last.period !== shop.periods[1] || last.contribution !== row.after ||
      points.some(p => typeof p.contribution !== 'bigint')) {
    return hold('История вклада не совпадает с отчётом.', 'Обновите историю до периода ' + shop.periods[1] + '.')
  }
  let days = 0
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1].period, b = points[i].period
    try {
      const { beforeDays, afterDays } = normalize([a, b], [])
      if (beforeDays !== afterDays || Date.parse(b.slice(0, 10)) - Date.parse(a.slice(-10)) !== 86400000) {
        throw new Error()
      }
      days = afterDays
    } catch {
      return hold('Несопоставимые периоды: ' + a + ' и ' + b + '.',
        'Уберите повторы и пропуски, сравните одинаковое число дней.')
    }
  }

  // Score each decision before updating either model with that period's result.
  let baselineError = 0n, trendError = 0n, chosenError = 0n
  const trend = (i: number) => {
    const base = points[i - 1].contribution
    return base + round(base - points[i - 3].contribution, 2n)
  }
  for (let i = 3; i < points.length; i++) {
    const base = points[i - 1].contribution
    const adjusted = trend(i)
    const chosen = trendError < baselineError ? adjusted : base
    const actual = points[i].contribution
    chosenError += abs(actual - chosen)
    baselineError += abs(actual - base)
    trendError += abs(actual - adjusted)
  }
  const count = BigInt(points.length - 3)
  const useTrend = trendError < baselineError
  const amount = useTrend ? trend(points.length) : last.contribution
  const mae = (sum: bigint) => rub(round(sum, count))
  const caution = count < 5n || chosenError >= baselineError || chosenError >= abs(amount) * count
  return {
    status: 'model', title: 'Вклад на следующие ' + days + ' дн.: ' + rub(amount), amount,
    detail: 'После ' + last.period + ': ' + (useTrend ? 'среднее изменение за два шага' : 'повтор последнего вклада') +
      '. Проверок: ' + count + '. Средняя абсолютная ошибка выбора: ' + mae(chosenError) +
      '; повтор: ' + mae(baselineError) + '; тренд: ' + mae(trendError) + '.',
    action: (caution ? 'Низкая уверенность. ' : 'Уверенность умеренная. ') +
      'Сверьте цену, наличие и затраты. При изменении условий пересчитайте прогноз по новому отчёту.',
  }
}

export function forecast257(ctx: Context): Insight[] {
  return ctx.entries.flatMap(entry => {
    const { shop, row, outcomes } = entry
    const scope = { group: 'Прогноз', sku: row.item.sku, store: shop.id }
    const cards: Insight[] = [{ ...scope, ...forecast(entry) }]
    const losses = outcomes.filter(o => o.actual < 0n && o.period <= shop.periods[1])
    const loss = losses[losses.length - 1]
    if (loss) {
      const label = { price: 'цена', ads: 'реклама', freight: 'логистика' }[loss.kind]
      cards.push({ ...scope, title: 'После действия вклад снизился: ' + label, status: 'check', amount: null,
        detail: loss.period + ': ожидалось ' + rub(loss.expected, true) + ', изменение ' +
          rub(loss.actual, true) + '. Это не доказывает влияние действия.',
        action: 'Перед повтором сверьте объём продаж и расходы. Не прибавляйте ожидаемый эффект к прогнозу.' })
    }
    return cards
  })
}
