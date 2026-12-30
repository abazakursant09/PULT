import { classify, type Entry as Stock } from './assortment'
import { guard60 } from './guard60'
import { formatDriverMoney as rub } from './money'
import { normalize } from './normalize237'
import { line } from './stock-calendar'
import type { Context, Entry, Insight } from './types250'

type Pick63 = {
  entry: Entry; title: string; spend: bigint; gain: bigint; action: string
  supplier?: string; units?: number
}
const count = (v: number) => Number.isSafeInteger(v) && v >= 0
const group = 'Бюджет'

export function capital63(ctx: Context): Insight[] {
  const { shops, entries, snapshot: cash } = ctx
  const hold = (detail: string, action: string): Insight[] => [{
    group, store: shops.length === 1 ? shops[0].id : undefined, status: 'hold',
    title: 'Бюджет не распределён', amount: null, detail, action,
  }]
  const large = () => hold('Слишком много сочетаний. Частичный план не выбран.',
    'Сократите число вариантов партий и повторите расчёт.')
  if (!cash?.stamp?.trim() || !cash.period || !cash.safe || !count(cash.safe) || cash.gap !== 0) {
    return hold('Нет подтверждённого свободного остатка без кассового разрыва.',
      'Обновите календарь платежей, резерв и уже принятые обязательства.')
  }
  const budget = BigInt(cash.safe)
  const valid = guard60(ctx)
  if (!entries.length || shops.some(s => !s.profitBasis?.length || s.partial || s.periods[1] !== cash.period) ||
      shops.reduce((n, s) => n + (s.profitBasis?.length ?? 0), 0) !== entries.length ||
      entries.some(e => !valid(e, 'price'))) {
    return hold('Есть пропуски, повторы или несверенный вклад товара.',
      'Сверьте магазины, период денег, возвраты, себестоимость и расходы по каждому SKU.')
  }

  const limits = new Map<string, { unit: string; limit: number }>()
  const stock: Stock[] = []
  const groups = new Map<string, Pick63[]>()
  const id = (e: Entry) => JSON.stringify([e.shop.id, e.row.item.sku])
  const missing = (e: Entry, action: string) => hold(e.shop.label + ' · SKU ' + e.row.item.sku +
    ': не подтверждены условия расчёта.', action)
  for (const entry of entries) {
    const { shop, row } = entry
    const { sku, unit, assortment: d, trial } = row.item
    const cost = row.cost!
    const options: Pick63[] = []
    groups.set(id(entry), options)
    if (d?.peer || (!d && !trial?.ads)) return missing(entry,
      'Уточните замещение товаров, условия партии или результаты рекламного теста.')
    if (d) {
      if (!valid(entry, 'buy') || cost <= 0n || d.asOf !== cash.period.split('/')[1] ||
          !d.supplierSku?.trim() || d.supplierSku !== d.supplierSku.trim() ||
          ![d.stock, d.reserved, d.incoming, d.demand, d.limit, d.pack, d.minimum, d.netUnit,
            d.revenue, d.fixed].every(count) || !d.pack || d.reserved > d.stock ||
          !d.series?.length || !d.series.every(count)) {
        return missing(entry, 'Проверьте остаток на дату отчёта, спрос, цену, пачку и лимит поставщика.')
      }
      const shared = limits.get(d.supplierSku)
      if (shared && (shared.unit !== unit || shared.limit !== d.limit)) {
        return missing(entry, 'Уточните общую единицу и лимит артикула ' + d.supplierSku + '.')
      }
      limits.set(d.supplierSku, { unit, limit: d.limit })
      let days: number
      try { days = normalize(shop.periods, []).afterDays }
      catch { return missing(entry, 'Сверьте даты двух отчётов.') }
      const qty = BigInt(row.item.pair[1].qty)
      const pace = qty * 7n / BigInt(days)
      const cap = cost + (row.after > 0n ? row.after / qty : 0n)
      stock.push({ id: id(entry), shop: shop.id, market: shop.market, sku, unit, cost,
        before: row.before, after: row.after, data: { ...d,
          demand: Math.min(d.demand, Number(pace)), netUnit: cap < BigInt(d.netUnit) ? Number(cap) : d.netUnit } })
    }
    const ad = trial?.ads
    if (trial && ad) {
      if (![trial.stock, trial.base, ad.control, ad.exposed, ad.attributed, ad.spend, ad.extraCosts].every(count) ||
          !ad.spend || !trial.base || ad.attributed > ad.exposed) {
        return missing(entry, 'Уточните контрольную группу, затраты теста и выручку на единицу.')
      }
      const spend = BigInt(ad.spend) + BigInt(ad.extraCosts)
      const gain = BigInt(ad.exposed - ad.control) * (BigInt(trial.base) - cost) - spend
      if (ad.exposed > ad.control && ad.exposed <= trial.stock && (!d || ad.exposed <= d.stock - d.reserved)
          && gain > 0n && spend <= budget) {
        options.push({ entry, title: 'Реклама', spend, gain,
          action: 'Повторите тест в том же масштабе. Сравните выкупы с контролем.' })
      }
    }
  }

  let work = 100000
  const sources = new Map(entries.map(e => [id(e), e]))
  for (const r of classify(stock)) {
    const entry = sources.get(r.id)!, d = r.data, options = groups.get(r.id)!
    const t = d.calendar, move = t?.offers?.move
    if (t && move) {
      if (d.series.length < 2 || ![t.production, t.shipping, t.intake, t.daily, t.aged,
        move.days, move.price, move.limit, move.fee].every(count) || move.days > 30 ||
        (d.incoming && (!t.eta || !count(t.eta)))) {
        return missing(entry, 'Уточните сроки, тариф хранения и плату за перемещение.')
      }
      // Never shrink forecast demand to manufacture a transferable surplus.
      const original = entry.row.item.assortment!
      const calendar = line({ ...r, data: { ...original, calendar: { ...t, offers: { move } } } }, 0)
      const transfer = calendar?.options.find(o => o.key === 'move')
      if (transfer && transfer.gain > 0n && transfer.cash > 0n) {
        const spend = BigInt(move.fee) + BigInt(t.daily) * BigInt(move.days) * BigInt(transfer.units)
        if (spend <= budget) options.push({ entry, title: 'Поставка: перемещение ' + transfer.units + ' ' + r.unit,
          spend, gain: transfer.gain, action: 'Сверьте спрос получателя. Эффект рассчитан против 30 дней хранения.' })
      }
    }
    if (r.hold) continue
    const pack = BigInt(d.pack)
    const start = (BigInt(Math.max(1, d.minimum)) + pack - 1n) / pack * pack
    const max = BigInt(Math.min(r.gap, d.limit))
    for (let q = start; q <= max; q += pack) {
      if (--work < 0) return large()
      const spend = r.cost * q + BigInt(d.fixed)
      if (spend > budget) break
      const gain = r.margin * q - BigInt(d.fixed)
      if (gain > 0n) options.push({ entry, title: 'Закупка: ' + q + ' ' + r.unit,
        spend, gain, supplier: d.supplierSku, units: Number(q),
        action: 'Сверьте недельный спрос и убедитесь, что партия ещё не заказана.' })
    }
  }

  // One alternative per store/SKU. Neither gains nor future proceeds replenish cash.
  const active = [...groups.values()].filter(options => options.length)
  if (active.length > 100) return large()
  const picks: Pick63[] = []
  let best: Pick63[] = [], spent = 0n, gain = 0n
  function visit(i: number, cost: bigint, profit: bigint): boolean {
    if (--work < 0) return false
    if (i === active.length) {
      if (profit > gain || (profit === gain && cost < spent)) {
        best = picks.slice()
        spent = cost
        gain = profit
      }
      return true
    }
    for (const option of active[i]) {
      if (--work < 0) return false
      if (cost + option.spend > budget) continue
      const shared = option.supplier ? limits.get(option.supplier) : undefined
      const qty = option.units ?? 0
      if (shared && shared.limit < qty) continue
      if (shared) shared.limit -= qty
      picks.push(option)
      if (!visit(i + 1, cost + option.spend, profit + option.gain)) return false
      picks.pop()
      if (shared) shared.limit += qty
    }
    return visit(i + 1, cost, profit)
  }
  if (!visit(0, 0n, 0n)) return large()
  if (!best.length) return hold('Нет подтверждённого прироста в пределах ' + rub(budget) + '.',
    'Проверьте стоимость партий, условия перемещения и результаты рекламного теста.')
  return [{
    group, store: shops.length === 1 ? shops[0].id : undefined, status: 'model', amount: gain,
    title: 'Общий бюджет', detail: 'Свободно ' + rub(budget) + ', расход ' + rub(spent) +
      ', остаток ' + rub(budget - spent) + '. Возможный прирост вклада ' + rub(gain) + '.',
    action: 'Сверьте сроки и платежи. Не складывайте с другими планами.',
  }, ...best.map(({ entry, title, spend, gain, action }): Insight => ({
    group, store: entry.shop.id, sku: entry.row.item.sku, title, status: 'model', amount: null,
    detail: 'Расход ' + rub(spend) + ', возможный прирост ' + rub(gain) + '.', action,
  }))]
}
