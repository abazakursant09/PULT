import { classify, optimize, type Entry as Stock } from './assortment'
import { guard60 } from './guard60'
import { formatDriverMoney as rub } from './money'
import { normalize } from './normalize237'
import type { Context, Insight } from './types250'

const count = (n: number) => Number.isSafeInteger(n) && n >= 0

export function buy479(ctx: Context): Insight[] {
  const { snapshot, shops, entries } = ctx
  const scope = { group: 'План', ...(shops.length === 1 ? { store: shops[0].id } : {}) }
  const hold = (detail: string, action: string): Insight[] => [{
    ...scope, title: 'Закупка не подтверждена', status: 'hold', amount: null, detail, action,
  }]
  if (!snapshot?.stamp?.trim() || snapshot.safe == null || !count(snapshot.safe) ||
      !snapshot.safe || snapshot.gap !== 0) {
    return hold('Нет положительного лимита сверх резерва или не исключён кассовый разрыв.',
      'Обновите календарь платежей и проверьте резерв на 90 дней. Прибыль не заменяет деньги.')
  }
  const budget = BigInt(snapshot.safe)
  const period = snapshot.period
  if (!period || !shops.length || shops.some(s => s.periods[1] !== period || s.partial) ||
      new Set(shops.map(s => s.id)).size !== shops.length) {
    return hold('Снимок денег и отчёты магазинов не сопоставлены.', 'Сверьте период и полный состав магазинов.')
  }
  const key = (store: string, sku: string) => JSON.stringify([store, sku])
  const expected = new Map(shops.flatMap(s => (s.profitBasis ?? []).map(item =>
    [key(s.id, item.sku), item] as const)))
  if (shops.some(s => !s.profitBasis?.length) || expected.size !== entries.length ||
      expected.size !== shops.reduce((n, s) => n + (s.profitBasis?.length ?? 0), 0)) {
    return hold('Нет полного списка товаров без повторов.', 'Сверьте детализацию SKU каждого магазина.')
  }
  const candidates: Stock[] = []
  const valid = guard60(ctx)
  const limits = new Map<string, { unit: string; limit: number }>()
  for (const entry of entries) {
    if (!valid(entry, 'buy')) return hold('Не подтверждены магазин, SKU или состав вклада.',
      'Сверьте валовые продажи, возвраты и расходы по каждой строке до расчёта общей закупки.')
    const { shop, row, points } = entry
    const { item, cost } = row
    const { sku, unit, assortment: d } = item
    const id = key(shop.id, sku)
    const p = points[points.length - 1]
    if (expected.get(id) !== item || !row.ready || item.direct || !sku.trim() || !unit.trim() ||
        typeof cost !== 'bigint' || cost <= 0n || !p || p.period !== period || p.cost !== cost ||
        p.contribution !== row.after || !count(p.qty) || p.qty !== item.pair[1].qty ||
        p.refunds !== 0 || item.pair[1].current || item.pair[1].previous) {
      return hold(`${shop.label} · ${sku}: не сверены продажи и вложения.`,
        'Проверьте повторы, возвраты, себестоимость единицы и вклад за текущий период.')
    }
    expected.delete(id)
    if (!d || d.asOf !== period.split('/')[1] || !d.supplierSku?.trim() ||
        d.supplierSku.trim() !== d.supplierSku || !d.pack || d.reserved > d.stock ||
        ![d.stock, d.reserved, d.incoming, d.pack, d.minimum, d.fixed, d.limit, d.demand,
          d.revenue, d.netUnit].every(count) || !d.series?.length || !d.series.every(count)) {
      return hold(`${shop.label} · ${sku}: нет сверенного остатка или условий партии.`,
        'Уточните остаток на конец периода, резерв, товар в пути, артикул поставщика, пачку и лимит.')
    }
    const shared = limits.get(d.supplierSku)
    if (shared && (shared.unit !== unit || shared.limit !== d.limit)) {
      return hold('Разные единицы или лимиты одного артикула поставщика.',
        'Подтвердите общий остаток поставщика в одной единице для всех магазинов.')
    }
    limits.set(d.supplierSku, { unit, limit: d.limit })
    let days: number
    try {
      days = normalize(shop.periods, []).afterDays
    } catch {
      return hold('Не подтверждена длина периода.', 'Сверьте даты продаж для оценки недельного спроса.')
    }
    const q = BigInt(p.qty)
    const pace = q * 7n / BigInt(days)
    const margin = q && row.after > 0n ? row.after / q : 0n
    const netUnit = BigInt(d.netUnit) > cost + margin ? Number(cost + margin) : d.netUnit
    const demand = pace < BigInt(d.demand) ? Number(pace) : d.demand
    candidates.push({ id, shop: shop.id, market: shop.market, sku, unit, cost,
      before: row.before, after: row.after, data: { ...d, demand, netUnit } })
  }

  // One portfolio allocation. Neither alternative purchases nor owner withdrawals are receipts.
  const rows = classify(candidates)
  const plan = optimize(rows, budget, 0n)
  if (!plan || plan.spend > budget) return hold('Не удалось проверить общие ограничения закупки.',
    'Сверьте единицы, лимиты общего артикула и число вариантов партий.')
  if (!plan.plan.size) return [{
    ...scope, title: 'Отложить закупку', status: 'check', amount: null,
    detail: `При лимите ${rub(budget)} нет выгодной партии в пределах недельной потребности за вычетом свободного остатка и поставок в пути.`,
    action: 'Проверьте минимальную партию, фиксированные расходы и маржу на единицу.',
  }]
  const lines: string[] = []
  let spent = 0n
  for (const r of rows) {
    const qty = plan.plan.get(r.id)
    if (qty === undefined) continue
    const d = r.data
    const shared = limits.get(d.supplierSku)
    if (!shared || !count(qty) || !qty || qty > shared.limit || qty % d.pack || qty < d.minimum) {
      return hold('Общий лимит или размер партии не подтверждён.', 'Сверьте доступность артикула и кратность пачки.')
    }
    shared.limit -= qty
    spent += BigInt(qty) * r.cost + BigInt(d.fixed)
    lines.push(`${r.shop} · ${r.sku}: спрос ${d.demand}, свободно ${d.stock - d.reserved}, в пути ${d.incoming}, купить ${qty} ${r.unit} (${qty / d.pack} пач.)`)
  }
  if (lines.length !== plan.plan.size || spent !== plan.spend || spent > budget || plan.remaining !== budget - spent) {
    return hold('Не сходится сумма закупки.', 'Сверьте расходы всех партий с единым лимитом денег.')
  }
  return [{
    ...scope, title: 'Проверка закупки по общему лимиту', status: 'model', amount: plan.spend,
    detail: `${lines.join('; ')}. Из ${rub(budget)} на партии с фиксированными расходами — ${rub(plan.spend)}, останется ${rub(plan.remaining)}. Расчётный вклад — ${rub(plan.gain)}.`,
    action: 'Сверьте цены и сроки прихода. Это один вариант, не добавляйте его к другим планам. Вывод денег ограничьте остатком.',
  }]
}
