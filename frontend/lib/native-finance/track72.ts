import { read66 } from './cost66'
import { formatDriverMoney as rub } from './money'
import { normalize } from './normalize237'
import type { Product66 } from './margin66'
import type { PulseShop } from './types'
import type { Insight } from './types250'

type Disk = Pick<Storage, 'getItem' | 'setItem'>
type Section = { name: string; rows: Insight[] }
type Sample = { sku: string; cost: string; amount: string }
type Snapshot = { revision: string; period: string; items: Sample[] }

function comparable(periods: string[]): boolean | null {
  try {
    const span = normalize(periods, [])
    return span.beforeDays === span.afterDays &&
      Date.parse(periods[1].slice(0, 10)) - Date.parse(periods[0].slice(-10)) === 86400000
  } catch { return null }
}

function validate(s: Snapshot): Snapshot {
  const seen = new Set<string>()
  if (!s || typeof s.revision !== 'string' || !s.revision.trim() || typeof s.period !== 'string' ||
      !Array.isArray(s.items)) throw Error('Повреждён снимок')
  for (const r of s.items) {
    if (!r || typeof r.sku !== 'string' || !r.sku.trim() || seen.has(r.sku) ||
        typeof r.cost !== 'string' || !/^[1-9]\d*$/.test(r.cost) ||
        typeof r.amount !== 'string' || !/^-?\d+$/.test(r.amount)) throw Error('Повреждён товар')
    seen.add(r.sku)
  }
  return { revision: s.revision, period: s.period, items: s.items }
}

export function track72(shops: PulseShop[], sections: Section[], disk?: Disk): Insight[] {
  const result: Insight[] = []
  const rows = new Map<string, Map<string, Insight | null>>()
  for (const line of sections[21]?.rows ?? []) {
    if (!line.store || !line.sku?.trim()) continue
    const bucket = rows.get(line.store) ?? new Map<string, Insight | null>()
    bucket.set(line.sku, bucket.has(line.sku) ? null : line)
    rows.set(line.store, bucket)
  }
  const seen = new Set<string>()
  for (const shop of shops) {
    const { id: store, costScope, market, revision, periods } = shop
    if (seen.has(store)) continue
    seen.add(store)
    const scope = { group: 'Разбор', store }
    const hold = (detail: string, action: string, sku?: string) => result.push({
      ...scope, sku, status: 'hold', amount: null, title: 'Изменение вклада не подтверждено', detail, action,
    })
    const equal = comparable(periods)
    if (!disk || !costScope?.trim() || !store.trim() || !market.trim() || !revision?.trim() ||
        shops.filter(s => s.id === store).length !== 1 || equal === null) {
      hold('Нет однозначной загрузки или доступа к истории.',
        'Сверьте магазин, хранилище браузера и даты отчётов.')
      continue
    }
    const bucket = rows.get(store)
    if (!bucket?.size) {
      hold('Нет строк расчёта по товару.', 'Загрузите отчёт с детализацией по SKU.')
      continue
    }
    const key = 'track72:' + JSON.stringify([costScope, market, store])
    const period = periods[1]
    const products = (shop as PulseShop & { items66?: Product66[] }).items66
    const basis = new Map<string, Product66 | null>()
    for (const p of products ?? []) basis.set(p.sku, basis.has(p.sku) ? null : p)
    const items: Sample[] = []
    for (const [sku, line] of bucket) {
      const cost = read66(disk, shop, sku)
      const p = basis.get(sku)
      if (!line || line.status !== 'fact' || typeof line.amount !== 'bigint' || cost === null ||
          (products && (!p || !p.complete || p.period !== period || p.missing.length ||
            p.qty === null || !Number.isSafeInteger(p.qty) || p.qty <= 0 ||
            p.amount === null || !Number.isSafeInteger(p.amount) ||
            BigInt(p.amount) - BigInt(p.qty) * cost !== line.amount))) {
        hold('Повтор SKU или неполная сверка вклада.', 'Проверьте период, расходы и цену закупки.', sku)
        continue
      }
      items.push({ sku, cost: String(cost), amount: String(line.amount) })
    }
    if (!items.length) continue
    let prior: Snapshot | null
    try {
      const raw = disk.getItem(key)
      const saved: (Snapshot & { previous?: Snapshot | null }) | null = raw === null ? null : JSON.parse(raw)
      const latest = saved && validate(saved)
      const repeat = latest?.revision === revision && latest.period === period
      if (latest && !repeat && (latest.revision === revision || latest.period >= period)) {
        hold('Конфликт ревизии, замена того же периода или более ранний отчёт.',
          'Для сравнения нужен новый отчёт за следующий период.')
        continue
      }
      // Re-rendering or exporting must not rotate the comparison baseline.
      prior = repeat ? (saved?.previous ? validate(saved.previous) : null) : latest
      if (prior && (prior.revision === revision || prior.period >= period)) throw Error('Конфликт снимков')
      const merged = new Map(repeat ? latest.items.map(r => [r.sku, r] as const) : [])
      for (const sample of items) merged.set(sample.sku, sample)
      const next = JSON.stringify({ revision, period, items: [...merged.values()], previous: prior })
      if (next !== raw) disk.setItem(key, next)
    } catch {
      hold('Не удалось прочитать или сохранить снимок.', 'Проверьте доступ к хранилищу браузера.')
      continue
    }
    const old = new Map(prior?.items.map(r => [r.sku, r]))
    for (const item of items) {
      const { sku } = item
      const previous = old.get(sku)
      if (!prior || !equal || prior.period !== periods[0] || !previous || previous.cost !== item.cost) {
        const reason = prior && (!equal || prior.period !== periods[0]) ? 'Периоды не соседние или разной длины.' :
          previous ? 'Изменилась себестоимость.' : 'Нет предыдущего снимка товара.'
        hold(reason + ' Сохранена новая база.', 'Загрузите следующий период с той же себестоимостью.', sku)
        continue
      }
      const before = BigInt(previous.amount), after = BigInt(item.amount), delta = after - before
      result.push({ ...scope, sku, status: 'fact', amount: delta, title: 'Изменение вклада по SKU',
        detail: periods[0] + ' → ' + period + ': ' + rub(before) + ' → ' + rub(after) +
          '. Разница: ' + rub(delta, true) + '. Причина изменения не установлена.',
        action: 'Сверьте выкупы, цену и расходы. Разница не доказывает эффект решения.' })
    }
  }
  return result
}
