import { classify, optimize, type Entry as Stock } from './assortment'
import { buy479 } from './buy479'
import { guard60 } from './guard60'
import { formatDriverMoney as rub } from './money'
import { normalize } from './normalize237'
import { simulate, type Trial } from './scenario'
import type { Context, Entry, Insight } from './types250'

const count = (n: number) => Number.isSafeInteger(n) && n >= 0
const key = (e: Entry) => JSON.stringify([e.shop.id, e.row.item.sku])
type Gain = { amount: bigint; detail: string }

// buy479 validates the whole portfolio. Reproduce its conservative lot bounds to
// obtain per-SKU quantities from the optimizer, never from formatted card text.
function deliveries(ctx: Context): Map<string, Gain> {
  const gains = new Map<string, Gain>()
  const safe = ctx.snapshot?.safe
  if (!safe || !count(safe)) return gains
  const [purchase] = buy479(ctx)
  if (purchase?.status !== 'model') return gains
  const stock: Stock[] = ctx.entries.map(e => {
    const { item, before, after, cost } = e.row
    const d = item.assortment!
    const qty = BigInt(item.pair[1].qty)
    const pace = qty * 7n / BigInt(normalize(e.shop.periods, []).afterDays)
    const cap = cost! + (after > 0n ? after / qty : 0n)
    return { id: key(e), shop: e.shop.id, market: e.shop.market, sku: item.sku, unit: item.unit,
      before, after, cost: cost!, data: { ...d, demand: Math.min(d.demand, Number(pace)),
        netUnit: cap < BigInt(d.netUnit) ? Number(cap) : d.netUnit } }
  })
  const rows = classify(stock)
  const plan = optimize(rows, BigInt(safe), 0n)
  if (!plan || plan.spend !== purchase.amount) return gains
  for (const row of rows) {
    const qty = plan.plan.get(row.id)
    if (!qty) continue
    const amount = BigInt(qty) * row.margin - BigInt(row.data.fixed)
    if (amount > 0n) gains.set(row.id, { amount, detail:
      'Партия ' + qty + ' ' + row.unit + ' из общего плана. Если недельный спрос подтвердится, за вычетом фиксированных расходов.' })
  }
  return gains
}

function trialGains(t: Trial, cost: bigint): { price?: Gain; ads?: Gain } {
  const gains: { price?: Gain; ads?: Gain } = {}
  if (![t.demand, t.spread, t.base, t.test, t.control, t.treated, t.stock, t.forward, t.reverse,
    t.fixed, t.baseRate].every(count) || !t.control || !t.treated || !t.demand || !t.base || !t.test ||
    !count(t.demand + t.spread) || t.baseRate >= 10000 || !Array.isArray(t.rates) ||
    t.rates.length !== 3 || ![...t.rates].every(r => count(r) && r < 10000)) return gains
  const ad = t.ads
  const validAd = ad && [ad.control, ad.exposed, ad.attributed, ad.spend, ad.extraCosts].every(count) &&
    ad.control > 0 && ad.exposed > ad.control && ad.exposed <= t.stock &&
    ad.attributed <= ad.exposed && ad.spend > 0
  const result = simulate({ ...t, ads: validAd ? ad : undefined }, cost)
  const amount = result.central.value - result.base.value
  if (t.test !== t.base && !result.blocked && amount > 0n) {
    gains.price = { amount, detail: 'Цена ' + rub(BigInt(t.test)) +
      ' вместо ' + rub(BigInt(t.base)) + '. Центральный сценарий теста с учётом возвратов и доставки.' }
  }
  if (result.ads && result.ads.gain > 0n) {
    gains.ads = { amount: result.ads.gain, detail: 'Разница с контролем: +' + result.ads.lift +
      ' ед. Расходы теста вычтены. Заказы по атрибуции не прибавлены.' }
  }
  return gains
}

export function options62(ctx: Context): Insight[] {
  const result: Insight[] = []
  const valid = guard60(ctx)
  const supply = deliveries(ctx)
  const seen = new Set<string>()
  for (const entry of ctx.entries) {
    const id = key(entry)
    if (seen.has(id)) continue
    seen.add(id)
    const { shop, row } = entry
    const { sku, trial, assortment: d } = row.item
    const ok = valid(entry, 'price')
    const variants = ok && trial && (!d || (d.asOf === shop.periods[1].slice(-10) &&
      count(d.stock) && count(d.reserved) && trial.stock <= d.stock - d.reserved))
      ? trialGains(trial, row.cost!) : {}
    function add(title: string, gain: Gain | undefined, missing: string, action: string) {
      const model = ok && gain && gain.amount > 0n ? gain : null
      result.push({ group: 'Разбор', store: shop.id, sku, title, status: model ? 'model' : 'hold',
        amount: model?.amount ?? null,
        detail: model ? model.detail + ' Возможный прирост вклада: ' + rub(model.amount) + '.'
          : ok ? missing : 'Нет однозначно сверенного вклада по SKU без возвратов.',
        action: !ok ? 'Сверьте магазин, продажи, комиссию, расходы и себестоимость.' : action })
    }
    add('Цена', variants.price, 'Нет положительного ценового теста в пределах запаса.',
      'Сверьте выкупы при обеих ценах и проверьте запас.')
    add('Реклама', variants.ads, 'Не подтверждён прирост сверх затрат на рекламу.',
      'Сравните показы с контрольной группой и вычтите все расходы теста.')
    add('Поставка', supply.get(id), 'Нет выгодной партии в подтверждённом общем плане.',
      'Сверьте остаток, спрос, лимит поставщика и свободные деньги.')
    // A negative contribution alone does not establish the benefit of leaving the range.
    const prior = row.item.pair?.[0]
    const exit = ok && d && prior && prior.previous === 0 && prior.current === 0 && prior.refunds === 0 &&
      d.asOf === shop.periods[1].slice(-10) && !d.peer &&
      !shop.profitBasis?.some(x => x.assortment?.peer === sku) &&
      d.stock === 0 && d.reserved === 0 && d.incoming === 0 && d.fixed === 0 &&
      count(d.netUnit) && BigInt(d.netUnit) <= row.cost! && row.before < 0n && row.after < 0n
    add('Ассортимент', exit ? { amount: -row.after,
      detail: 'Если убрать SKU, все переменные расходы исчезнут, а спрос не перейдёт на другие товары. Без затрат на выход.' } : undefined,
      'Выгода от вывода товара не подтверждена.',
      'Проверьте повторяемость убытка, остатки и замещение другими товарами.')
  }
  return result
}
