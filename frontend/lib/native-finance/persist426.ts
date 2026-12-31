import { formatDriverMoney as rub } from './money'
import { normalize } from './normalize237'
import type { Context, Insight } from './types250'

const names = { price: 'Цена', ads: 'Реклама', freight: 'Доставка' }

function adjacent(a: string, b: string): boolean {
  try {
    const { beforeDays, afterDays } = normalize([a, b], [])
    return beforeDays === afterDays && Date.parse(b.slice(0, 10)) - Date.parse(a.slice(-10)) === 86400000
  } catch {
    return false
  }
}

export function persist426(ctx: Context): Insight[] {
  const result: Insight[] = []
  for (const { shop, row, points, outcomes, choices } of ctx.entries) {
    if (!outcomes.length || points.length < 3 || !row.ready || row.item.direct) continue
    const last = outcomes[outcomes.length - 1]
    const scope = { group: 'Разбор', store: shop.id, sku: row.item.sku }
    const hold = (detail: string, action: string) => result.push({
      ...scope, title: 'Устойчивость результата не проверена', status: 'hold', amount: null, detail, action,
    })
    // A second outcome in the follow-up window means a new choice at the first check.
    const i = points.findIndex(p => p.period === last.period)
    if (i === points.length - 1) {
      if (outcomes.some(o => o.period === points[i - 1].period)) {
        hold('В следующем периоде уже сверено новое решение. Результаты нельзя объединять.',
          'Оставьте новый выбор без изменений ещё на один период и сверьте вклад заново.')
      }
      continue
    }
    const base = points[i - 1], check = points[i], next = points[i + 1]
    if (!base || !check || !next || !adjacent(base.period, check.period) ||
        !adjacent(check.period, next.period) ||
        [base, check, next].some(p => points.filter(x => x.period === p.period).length !== 1)) {
      hold('Для сверки за ' + last.period + ' нет непрерывной цепочки равной длины.',
        'Загрузите базовый отчёт, период сверки и следующий период без пропусков и пересечений.')
      continue
    }
    if (choices?.includes(check.period) || outcomes.some(o => o.period === next.period) ||
        outcomes.filter(o => o.period === check.period).length !== 1) {
      hold('Обнаружен новый выбор или повтор сверки.', 'Разделите решения и проверьте даты выбора.')
      continue
    }
    if (check.contribution - base.contribution !== last.actual) {
      hold('Сохранённая сверка не совпадает с изменением вклада.',
        'Проверьте версии отчётов и себестоимость SKU до и после решения.')
      continue
    }
    const delta = next.contribution - base.contribution
    const title = last.actual > 0n
      ? delta >= last.actual ? 'Прирост сохранился' : delta > 0n ? 'Прирост сохранился частично' : 'Прирост не сохранился'
      : delta > 0n ? 'Вклад превысил базу позже' : 'Устойчивого прироста нет'
    result.push({
      ...scope, title: names[last.kind] + ': ' + title, status: 'fact', amount: delta,
      detail: 'База ' + base.period + ': ' + rub(base.contribution) + '. Изменение к базе: ' +
        check.period + ' — ' + rub(last.actual, true) + '; ' + next.period + ' — ' +
        rub(delta, true) + '. Связь с действием не доказана.',
      action: delta > 0n && delta >= last.actual && last.actual > 0n
        ? 'Перед расширением проверьте, сохранились ли объём продаж и расходы на единицу.'
        : 'Сравните объём продаж, возвраты и расходы на единицу до повторения действия.',
    })
  }
  return result
}
