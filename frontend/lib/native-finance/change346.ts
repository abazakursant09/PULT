import { formatDriverMoney as rub } from './money'
import { trust316 } from './trust316'
import type { Context, Insight } from './types250'

export function change346(ctx: Context): Insight[] {
  const result: Insight[] = []
  const seen = new Set<string>()
  for (const shop of ctx.shops) {
    const store = shop.id
    if (seen.has(store)) continue
    seen.add(store)
    const scope = { group: 'Разбор', store }
    // Keep duplicate shops visible to the evidence check, but never pool stores.
    const shops = ctx.shops.filter(s => s.id === store)
    const entries = ctx.entries.filter(e => e.shop.id === store)
    const [proof] = trust316({ ...ctx, shops, entries })
    if (proof.status !== 'fact' || proof.amount === null) {
      result.push({ ...scope, sku: proof.sku, status: 'hold', amount: null,
        title: 'Изменение вклада не рассчитано', detail: proof.detail, action: proof.action })
      continue
    }

    let before = 0n, after = 0n, growth = 0n, decline = 0n
    const changes = entries.map(({ row }) => {
      const delta = row.after - row.before
      before += row.before
      after += row.after
      if (delta > 0n) growth += delta
      if (delta < 0n) decline -= delta
      return { row, delta }
    })
    const net = after - before
    if (after !== proof.amount || growth - decline !== net) {
      result.push({ ...scope, status: 'hold', amount: null, title: 'Расхождение в итогах магазина',
        detail: 'Изменения по SKU не сходятся с итогами периодов.',
        action: 'Сверьте состав товаров и расчёт вклада за оба периода.' })
      continue
    }

    const covered = growth < decline ? growth : decline
    result.push({ ...scope, status: 'fact', amount: net, title: 'Чистое изменение вклада магазина',
      detail: `${shop.periods[0]}: ${rub(before)} → ${shop.periods[1]}: ${rub(after)}. ` +
        `Рост ${rub(growth)} − снижение ${rub(decline)} = ${rub(net, true)}. Это вклад, не чистая прибыль.`,
      action: growth || decline ? 'Разберите изменения по товарам ниже. Не прибавляйте их к итогу повторно.'
        : 'Вклад каждого SKU остался прежним. Проверьте, менялись ли продажи и расходы внутри строк.' })
    if (decline > 0n) {
      result.push({ ...scope, status: 'fact', amount: covered, title: 'Покрытие снижения другими SKU',
        detail: `Из снижения на ${rub(decline)} рост других товаров покрыл ${rub(covered)}. ` +
          `Не покрыто: ${rub(decline - covered)}. Это взаимозачёт изменений, не выплата.`,
        action: 'Проверьте товары со снижением отдельно, даже если общий вклад вырос.' })
    }

    const magnitude = (n: bigint) => n < 0n ? -n : n
    changes.sort((a, b) => {
      const x = magnitude(a.delta), y = magnitude(b.delta)
      return x === y ? a.row.item.sku.localeCompare(b.row.item.sku) : x > y ? -1 : 1
    })
    for (const { row, delta } of changes) {
      if (delta === 0n) continue
      const sku = row.item.sku
      result.push({ ...scope, sku, status: 'fact', amount: delta,
        title: (delta > 0n ? 'Рост вклада · ' : 'Снижение вклада · ') + sku,
        detail: `${rub(row.before)} → ${rub(row.after)}. Изменение: ${rub(delta, true)}.`,
        action: delta > 0n ? 'Сравните число выкупов и вклад на единицу до расширения закупки.'
          : 'Сверьте выкупы, возвраты и расходы на единицу за оба периода.' })
    }
  }
  return result
}
