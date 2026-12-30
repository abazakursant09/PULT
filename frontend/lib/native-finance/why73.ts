import type { PulseShop } from './types'
import type { Insight } from './types250'
import type { Product66 } from './margin66'
import { formatDriverMoney as rub, roundDriverDivision } from './money'

type Item = Product66 & { freight?: number | null; ads?: number | null; hasReturns?: boolean; previous67?: Item }
type Section = { name: string; rows: Insight[] }
const key = (store?: string, sku?: string) => JSON.stringify([store, sku])

function index<T>(pairs: [string, T][]) {
  const result = new Map<string, T | null>()
  for (const [id, value] of pairs) result.set(id, result.has(id) ? null : value)
  return result
}

function ready(p: Item, period: string) {
  return p.period === period && p.complete && !p.hasReturns && !p.missing.length &&
    Number.isSafeInteger(p.amount) && Number.isSafeInteger(p.qty) && p.qty! > 0 &&
    Number.isSafeInteger(p.sales) && p.sales! > 0 && p.amount! <= p.sales! &&
    p.refs.length > 0 && p.refs.every(ref => /строка\s+\d+/i.test(ref))
}

export function why73(shops: PulseShop[], rows: Insight[], sections: Section[]): Insight[] {
  const stores = index(shops.map(s => [s.id, s]))
  const items = index<Item>(shops.flatMap(s =>
    ((s as PulseShop & { items66?: Item[] }).items66 ?? []).map((p): [string, Item] => [key(s.id, p.sku), p])))
  const cards = (name: string) => index<Insight>(sections.filter(s => s.name === name)
    .flatMap(s => s.rows).map(r => [key(r.store, r.sku), r]))
  const plans = cards('План по товарам'), losses = cards('Потери ассортимента')

  return rows.map(r => {
    if (!r.store || !r.sku || r.status !== 'fact' || r.amount === null ||
        r.title !== 'Изменение вклада по SKU' || r.detail.includes('Вклад статей:')) return r
    const shop = stores.get(r.store), id = key(r.store, r.sku)
    const now = items.get(id), old = now?.previous67
    if (shop?.market !== 'ozon' || !now || !old || old.sku !== r.sku ||
        !ready(now, shop.periods[1]) || !ready(old, shop.periods[0])) return r

    // track72 stores the two snapshot balances in its formatted detail only.
    const prefix = old.period + ' → ' + now.period + ': '
    if (!r.detail.startsWith(prefix)) return r
    const pair = r.detail.slice(prefix.length).split('. ')[0].split(' → ')
    const cents = (v: string) => v.replace(/[\s₽,]/g, '').replace('−', '-')
    if (pair.length !== 2 || !pair.every(v => /^-?\d+$/.test(cents(v)))) return r
    const [before, after] = pair.map(v => BigInt(cents(v)))
    if (pair[0] !== rub(before) || pair[1] !== rub(after) || after - before !== r.amount) return r
    const goods = BigInt(now.amount!) - after
    if (goods < 0n || goods % BigInt(now.qty!) !== 0n) return r
    const cost = goods / BigInt(now.qty!)
    if (BigInt(old.amount!) - cost * BigInt(old.qty!) !== before) return r
    const plan = plans.get(id), loss = losses.get(id)
    if (plan === null || loss === null || (!plan && !loss)) return r
    if (plan && (plan.status !== 'fact' || plan.amount !== r.amount ||
        !plan.detail.startsWith(now.period + ' · Вклад после себестоимости: ' + pair.join(' → ') + '.'))) return r
    if (loss && (loss.status !== 'fact' || !loss.detail.startsWith(
      now.period + ' · ' + r.sku + '. Вклад ' + rub(after) + '. Было ' + rub(before) + '.'))) return r

    const parts: [string, bigint][] = [
      ['продажи', BigInt(now.sales!) - BigInt(old.sales!)],
      ['себестоимость объёма', cost * (BigInt(old.qty!) - BigInt(now.qty!))],
    ]
    for (const [field, label] of [['freight', 'доставка'], ['ads', 'реклама']] as const)
      if (Number.isSafeInteger(old[field]) && Number.isSafeInteger(now[field]))
        parts.push([label, BigInt(old[field]!) - BigInt(now[field]!)])
    const rest = r.amount - parts.reduce((sum, [, n]) => sum + n, 0n)
    if (rest) parts.push(['остальные начисления', rest])
    const changes = parts.filter(([, n]) => n !== 0n).sort((a, b) => a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0)
    const breakdown = changes.map(([label, n]) => label + ' ' + rub(n, true)).join('; ')
    const refs = [old, now].map(p => p.period + ': ' + [...new Set(p.refs)].join('; ')).join('\n')
    const sameVolume = changes[0]?.[0] === 'продажи' && changes[0][1]<0n && now.qty===old.qty
    const price = (v:number) => rub(roundDriverDivision(BigInt(v),BigInt(now.qty!)))
    const advice = sameVolume
      ? 'Выкупы не изменились: '+now.qty+' шт. Средняя цена: '+price(old.sales!)+' → '+price(now.sales!)+'. Сначала сверьте цену и скидки в строках продаж. '
      : changes[0]?.[1]<0n ? 'Сначала проверьте статью «'+changes[0][0]+'». ' : ''
    return { ...r, detail: r.detail + '\nВклад статей: ' + (breakdown || 'без изменений') +
      '. Итого: ' + rub(r.amount, true) + '. Источник: XLSX по SKU, строки за каждый период:\n' + refs,
      action: advice + r.action }
  })
}
