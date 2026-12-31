import { classify, type Entry as Stock } from './assortment'
import { formatDriverMoney as rub } from './money'
import type { Context, Entry, Insight } from './types250'

type Option = { title: string; spend: bigint; gain: bigint; units: number; supplier?: string }
type Group = { entry: Entry; options: Option[] }
const count = (n: number) => Number.isSafeInteger(n) && n >= 0
const key = (e: Entry) => JSON.stringify([e.shop.market, e.shop.id, e.row.item.sku])
const group = 'Бюджет'

export function allocation258(ctx: Context): Insight[] {
  const result: Insight[] = []
  const hold = (detail: string, action: string): Insight[] =>
    [{ group, status: 'hold', title: 'Распределение приостановлено', detail, action, amount: null }]
  const s = ctx.snapshot
  if (!s || s.safe === null || !count(s.safe) || s.gap !== 0 || !s.safe) {
    return hold(s?.gap && count(s.gap) ? 'Кассовый разрыв на 90 дней: ' + rub(BigInt(s.gap)) + '.'
      : 'Нет положительного свободного лимита без кассового разрыва.',
    'Сверьте остаток, резерв, обязательства и уже запланированные закупки в календаре.')
  }
  const budget = BigInt(s.safe)
  const groups = new Map<string, Group>()
  const stock: Stock[] = []
  const limits = new Map<string, { unit: string; limit: number }>()
  const dates = new Set<string>()
  const seen = new Set<string>()
  const peers = new Set<string>()
  const exclude = (entry: Entry, detail: string) => {
    result.push({ group, status: 'check', title: 'Вне расчёта', store: entry.shop.id,
      sku: entry.row.item.sku, amount: null, detail, action: 'Сверьте условия по этому SKU перед расходами.' })
  }
  for (const e of ctx.entries) {
    const id = key(e)
    if (seen.has(id)) return hold('Повтор товара в одном магазине.', 'Уберите повтор до распределения бюджета.')
    seen.add(id)
    const peer = e.row.item.assortment?.peer
    if (peer) {
      peers.add(id)
      peers.add(JSON.stringify([e.shop.market, e.shop.id, peer]))
    }
  }

  for (const e of ctx.entries) {
    const { shop, row } = e
    const { item, cost } = row
    const { sku, unit, assortment: d, trial } = item
    const id = key(e)
    if (!shop.id.trim() || !sku.trim() || !unit.trim() || row.ready !== true || item.direct ||
        shop.partial?.rows.some(r => r.sku === sku) || typeof cost !== 'bigint' || cost < 0n ||
        peers.has(id)) {
      exclude(e, 'Не сверены затраты или возможен переток спроса между товарами.')
      continue
    }
    const options: Option[] = []
    groups.set(id, { entry: e, options })
    if (d) {
      if (!d.supplierSku?.trim() || ![d.stock, d.reserved, d.incoming, d.demand, d.limit,
        d.fixed, d.pack, d.minimum, d.netUnit, d.revenue].every(count) || d.reserved > d.stock ||
        !d.pack || !Array.isArray(d.series) || !d.series.every(count) ||
        !Number.isFinite(Date.parse(d.asOf)) || new Date(d.asOf).toISOString().slice(0, 10) !== d.asOf) {
        exclude(e, 'Не подтверждены складской снимок, резерв или параметры партии.')
        continue
      }
      dates.add(d.asOf)
      const prior = limits.get(d.supplierSku)
      if (prior && (prior.limit !== d.limit || prior.unit !== unit)) {
        return hold('Расходятся единицы или лимиты по артикулу ' + d.supplierSku + '.',
          'Сверьте общий лимит поставщика во всех магазинах.')
      }
      limits.set(d.supplierSku, { unit, limit: d.limit })
      stock.push({ id, shop: shop.id, market: shop.market, sku, unit, data: d, cost,
        before: row.before, after: row.after })
    }

    const ad = trial?.ads
    if (trial && ad && [trial.base, trial.stock, ad.control, ad.exposed, ad.attributed,
      ad.spend, ad.extraCosts].every(count) && ad.spend > 0 && ad.attributed <= ad.exposed &&
      ad.exposed > ad.control && trial.stock >= ad.exposed && (!d || d.stock - d.reserved >= ad.exposed)) {
      const lift = ad.exposed - ad.control
      const spend = BigInt(ad.spend) + BigInt(ad.extraCosts)
      const gain = BigInt(lift) * (BigInt(trial.base) - cost) - spend
      if (trial.base > 0 && gain > 0n && spend <= budget) {
        options.push({ title: `Реклама: показ ${ad.exposed}, контроль ${ad.control}, разница +${lift} ед.`,
          spend, gain, units: 0 })
      }
    }
    if (!options.length && (ad || item.pair[1].ads > 0)) {
      exclude(e, 'Реклама: нет подтверждённого положительного теста в пределах запаса и бюджета. Атрибуция не равна приросту.')
    }
  }
  if (dates.size > 1) return hold('Складские остатки на разные даты.', 'Обновите снимки на один день.')

  const tooLarge = () => hold('Слишком много допустимых сочетаний для точного расчёта.',
    'Сократите число партий или товаров. Частичный план не выбран.')
  let work = 100_000
  for (const r of classify(stock)) {
    const { entry, options } = groups.get(r.id)!
    const d = r.data
    const start = options.length
    if (!r.hold && r.cost > 0n && r.gap > 0) {
      const pack = BigInt(d.pack)
      const first = (BigInt(Math.max(1, d.minimum)) + pack - 1n) / pack * pack
      const max = BigInt(Math.min(r.gap, d.limit))
      const affordable = (budget - BigInt(d.fixed)) / r.cost
      if (first + pack * BigInt(work) <= max && first + pack * BigInt(work) <= affordable) return tooLarge()
      for (let q = first; q <= max; q += pack) {
        if (--work < 0) return tooLarge()
        const spend = q * r.cost + BigInt(d.fixed)
        if (spend > budget) break
        const gain = q * r.margin - BigInt(d.fixed)
        if (gain > 0n) options.push({ title: `Закупка: ${q} ${r.unit} · ${d.supplierSku}`,
          spend, gain, units: Number(q), supplier: d.supplierSku })
      }
    }
    if (options.length === start) exclude(entry,
      `Закупка: нехватка ${r.gap} ед., упаковка ${d.pack}, минимум ${d.minimum}. Нет допустимой выгодной партии.`)
  }

  // Unlike a purchase-only optimizer, keep a whole trial and every feasible lot
  // mutually exclusive for one store/SKU, with shared supplier quantities.
  const active = [...groups.values()].filter(g => g.options.length)
  if (active.length > 100) return tooLarge()
  const used = new Map<string, number>()
  const picks = new Map<Group, Option>()
  let best = new Map<Group, Option>()
  let gain = 0n, spent = 0n
  function visit(i: number, cash: bigint, effect: bigint): boolean {
    if (i === active.length) {
      if (effect > gain || (effect === gain && cash < spent)) {
        best = new Map(picks)
        gain = effect
        spent = cash
      }
      return true
    }
    const g = active[i]
    for (const option of g.options) {
      if (--work < 0) return false
      if (cash + option.spend > budget) continue
      const supplier = option.supplier
      const prior = supplier ? used.get(supplier) ?? 0 : 0
      if (supplier && option.units > limits.get(supplier)!.limit - prior) continue
      if (supplier) used.set(supplier, prior + option.units)
      picks.set(g, option)
      if (!visit(i + 1, cash + option.spend, effect + option.gain)) return false
      picks.delete(g)
      if (supplier) used.set(supplier, prior)
    }
    return visit(i + 1, cash, effect)
  }
  if (!visit(0, 0n, 0n)) return tooLarge()
  for (const g of active) {
    const chosen = best.get(g)
    const { entry } = g
    const alternative = g.options.reduce<Option | null>((prior, option) => {
      if (chosen && !!chosen.supplier === !!option.supplier) return prior
      return !prior || option.gain > prior.gain ? option : prior
    }, null)
    const comparison = alternative
      ? `Вне плана: ${alternative.title}, расход ${rub(alternative.spend)}, вклад ${rub(alternative.gain)}.`
      : ''
    if (!chosen) {
      exclude(entry, comparison + ' Выбрана другая комбинация при общем бюджете и лимитах поставщика.')
      continue
    }
    result.push({ group, store: entry.shop.id, sku: entry.row.item.sku, status: 'model',
      title: chosen.title, amount: null,
      detail: `Расход ${rub(chosen.spend)}, расчётный вклад ${rub(chosen.gain)}.` + (comparison ? ' ' + comparison : ''),
      action: chosen.supplier ? 'Сверьте остатки и убедитесь, что партия ещё не заказана.'
        : 'Повторите только в масштабе теста с контролем. Прирост не гарантирован.' })
  }
  result.unshift({ group, status: best.size ? 'model' : 'hold', amount: best.size ? gain : null,
    title: best.size ? 'Общий бюджет закупок и рекламы' : 'Нет подтверждённых вариантов',
    detail: `После резерва, обязательств и плана на 90 дней: ${rub(budget)}. Расход ${rub(spent)}, остаток ${rub(budget - spent)}. ` +
      (best.size ? `Возможный вклад ${rub(gain)}, не свободные деньги.` : 'Средства не распределены.'),
    action: best.size ? 'Проверьте календарь с выбранными расходами. Не добавляйте этот сценарий к другим планам.'
      : 'Уточните спрос, складской запас, цены поставщика и результат контрольного теста.' })
  return result
}
