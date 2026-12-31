import type { Line80, Month80, Run80 } from './business80'
import { formatDriverMoney as rub } from './money'
import type { Insight } from './types250'

const fields = ['sales', 'stock', 'fees', 'returns', 'days', 'out', 'promoDays', 'promo'] as const
const unique = (refs: string[]) => [...new Set(refs.map(s => s.trim()).filter(Boolean))]
const source = (refs: string[]) => refs.length ? ' Источник: ' + refs.join('; ') : ''

export function merge80(parts: Line80[]): Line80[] {
  const markets = new Map<string, string>()
  const groups = new Map<string, { line: Line80; months: Map<string, Month80> }>()
  for (const part of parts) {
    const { market, store, sku, barcode, pack } = part
    if (![market, store, sku, barcode].every(s => s.trim() && s.trim() === s) ||
        !Number.isSafeInteger(pack) || pack < 1)
      throw Error('Проверьте площадку, магазин, SKU, штрихкод и размер упаковки.')
    if (markets.has(store) && markets.get(store) !== market)
      throw Error('Один магазин указан на разных площадках: ' + store)
    markets.set(store, market)
    const key = JSON.stringify([store, sku])
    let group = groups.get(key)
    if (!group) {
      group = { line: { ...part, months: [], refs: [] }, months: new Map() }
      groups.set(key, group)
    }
    if (group.line.barcode !== barcode || group.line.pack !== pack)
      throw Error(`Магазин ${store}, SKU ${sku}: различаются штрихкод или упаковка.`)
    group.line.refs.push(...part.refs)
    for (const m of part.months) {
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m.month) || !fields.every(f => Number.isSafeInteger(m[f])))
        throw Error(`Магазин ${store}, SKU ${sku}: проверьте месяц и целые значения отчёта.`)
      const prior = group.months.get(m.month)
      if (prior && fields.some(f => prior[f] !== m[f]))
        throw Error(`Магазин ${store}, SKU ${sku}: расходятся данные за ${m.month}.`)
      if (prior) prior.refs.push(...m.refs)
      else group.months.set(m.month, { ...m, refs: [...m.refs] })
    }
  }
  return Array.from(groups.values(), ({ line, months }) => ({
    ...line, refs: unique(line.refs),
    months: Array.from(months.values(), m => ({ ...m, refs: unique(m.refs) }))
      .sort((a, b) => a.month.localeCompare(b.month)),
  }))
}

const index = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5))

export function history80(run: Run80): Insight[] {
  const lines = merge80(run.lines)
  if (!lines.length) return []
  let compared = 0
  const rows = lines.map(({ market, store, sku, months, refs }): Insight => {
    const [a, b] = months.slice(-2)
    const scope = { store, sku, group: 'Разбор', amount: null }
    const links = source(unique([...refs, ...(a?.refs ?? []), ...(b?.refs ?? [])]))
    if (!a || !b || index(b.month) !== index(a.month) + 1) {
      return { ...scope, status: 'hold', title: market + ' · нет соседних месяцев',
        detail: (b ? `Между ${a.month} и ${b.month} есть пропуск.` :
          a ? `Есть только ${a.month}.` : 'Нет месячных данных.') + links,
        action: 'Добавьте отчёты за два последних месяца подряд. Пропуск не равен нулю.' }
    }
    compared++
    const units = (field: 'sales' | 'stock' | 'returns') => {
      const delta = BigInt(b[field]) - BigInt(a[field])
      return `${a[field]} → ${b[field]} шт. (${delta > 0n ? '+' : ''}${delta})`
    }
    const fees = rub(BigInt(b.fees) - BigInt(a.fees), true)
    return { ...scope, status: 'fact', title: `${market} · ${sku} · ${a.month} → ${b.month}`,
      detail: `Продажи: ${units('sales')}. Расходы: ${rub(BigInt(a.fees))} → ${rub(BigInt(b.fees))} (${fees}). ` +
        `Остаток: ${units('stock')}. Возвраты: ${units('returns')}.` + links,
      action: 'Сравните дни без товара и акции: месячные итоги сами по себе не объясняют изменение спроса.' }
  })
  const allRefs = unique(lines.flatMap(l => [...l.refs, ...l.months.slice(-2).flatMap(m => m.refs)]))
  return [{ group: 'Разбор', status: compared === rows.length ? 'fact' : 'hold', amount: null,
    title: 'История по магазинам и SKU',
    detail: `Соседние месяцы есть у ${compared} из ${rows.length} позиций.` + source(allRefs),
    action: compared === rows.length ? 'Смотрите изменения по каждому товару отдельно.' :
      'Дополните месяцы по позициям без сравнения.' }, ...rows]
}
