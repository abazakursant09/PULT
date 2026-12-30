import { history } from './history237'
import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import type { Context, Insight } from './types250'

const valid = (n: number) => Number.isSafeInteger(n) && n >= 0

function percent(bps: bigint, signed = false): string {
  const n = bps < 0n ? -bps : bps
  const sign = bps < 0n ? '−' : signed && n > 0n ? '+' : ''
  return sign + String(n / 100n) + ',' + String(n % 100n).padStart(2, '0')
}

export function ads265(ctx: Context): Insight[] {
  const result: Insight[] = []
  for (const shop of ctx.shops) {
    const base = { group: 'Разбор', store: shop.id }
    const items = shop.profitBasis ?? []
    const aggregate = shop.lines.filter(l => l.key === 'ads:net')
    const total = aggregate.length === 1 ? aggregate[0]
      : aggregate.length ? undefined : history(shop).find(m => m.key === 'ads')
    const unique = new Set(items.map(item => item.sku)).size === items.length
    const complete = items.length && unique && !shop.partial &&
      items.every(item => item.pair.length === 2 && item.pair.every(p => valid(p.ads)))
    const title = 'Сверка рекламы по SKU'
    if (!complete || !total || !valid(total.before) || !valid(total.after)) {
      result.push({ ...base, title, status: 'hold', amount: null,
        detail: !complete ? 'Нет полного списка товаров без повторов за оба периода.'
          : 'Нет однозначного итога рекламы магазина за оба периода.',
        action: 'Сверьте строки товаров и общий расход на рекламу за одинаковые даты.' })
    } else {
      const sum = (i: number) => items.reduce((s, item) => s + BigInt(item.pair[i].ads), 0n)
      const current = sum(1)
      const diff = BigInt(total.after) - current
      const previous = BigInt(total.before) - sum(0)
      const mismatch = diff !== 0n || previous !== 0n
      result.push({ ...base, title, status: mismatch ? 'check' : 'fact', amount: diff,
        detail: `Магазин: ${rub(BigInt(total.after))}, по SKU: ${rub(current)}. Разница (итог минус SKU): ${rub(previous, true)} → ${rub(diff, true)}. ${total.ref}`,
        action: mismatch ? 'Сверьте корректировки и расходы без артикула. Не распределяйте разницу автоматически.'
          : 'Итоги совпали. Не прибавляйте общий расход к расходам по товарам.' })
    }

    const rows = new Map(ctx.entries.filter(e => e.shop === shop).map(e => [e.row.item, e.row]))
    const partial = new Set(shop.partial?.rows.map(r => r.sku))
    for (const item of items) {
      const row = rows.get(item)
      if (!unique || !row?.ready || item.direct || partial.has(item.sku)) continue
      const [a, b] = item.pair
      if (!a || !b || !valid(a.ads) || !valid(b.ads) || (!a.ads && !b.ads)) continue
      const scope = { ...base, sku: item.sku }
      const spend = BigInt(b.ads)
      if (item.net || !valid(a.sales) || !valid(b.sales) || !a.sales || !b.sales) {
        result.push({ ...scope, title: 'Изменение ДРР', status: 'hold', amount: null,
          detail: 'Для доли рекламных расходов нужны положительные продажи до удержаний в обоих периодах.',
          action: 'Сверьте выручку по SKU. Не подменяйте продажи суммой к выплате.' })
      } else {
        const x = BigInt(a.sales), y = BigInt(b.sales), old = BigInt(a.ads)
        const delta = round((spend * x - old * y) * 10000n, x * y)
        result.push({ ...scope, title: 'Изменение ДРР', status: 'fact', amount: null,
          detail: `Реклама / продажи до удержаний: ${percent(round(old * 10000n, x))}% → ${percent(round(spend * 10000n, y))}% (${percent(delta, true)} п. п.).`,
          action: 'Сравните динамику расходов и продаж. ДРР не измеряет отдачу кампании.' })
      }
      if (row.cost == null || row.cost < 0n) {
        result.push({ ...scope, title: 'Вклад до рекламы', status: 'hold', amount: null,
          detail: 'Себестоимость товара не подтверждена.', action: 'Уточните себестоимость единицы перед расчётом лимита рекламы.' })
        continue
      }
      const contribution = row.after + spend
      result.push({ ...scope, title: 'Вклад до рекламы', status: 'fact', amount: contribution,
        detail: `Вклад после рекламы ${rub(row.after)} плюс расход ${rub(spend)} = ${rub(contribution)} до рекламы.`,
        action: 'Сверьте вклад с комиссией, логистикой и себестоимостью. Это не доход от кампании.' })
      result.push({ ...scope, title: 'Предел рекламы при тех же продажах', status: 'model',
        amount: contribution < 0n ? null : contribution,
        detail: (contribution < 0n ? `Даже без рекламы дефицит ${rub(-contribution)}.`
          : `Для неотрицательного вклада — до ${rub(contribution)} за период.`) + ' При неизменных продажах и прочих расходах.',
        action: contribution < 0n ? 'Проверьте цену и затраты на единицу до изменения бюджета.'
          : 'Сопоставьте лимит с планом расходов и проверьте продажи после изменения бюджета.' })
      if (spend > 0n && row.after < 0n) {
        result.push({ ...scope, title: 'Отрицательный вклад после рекламы', status: 'check', amount: row.after,
          detail: `Вклад SKU ${rub(row.after)} при расходе ${rub(spend)}. Убыток товара не доказывает отрицательную отдачу кампании.`,
          action: 'Сверьте заказы и возвраты по кампании, сравните с контрольной группой.' })
      }
    }
  }
  return result
}
