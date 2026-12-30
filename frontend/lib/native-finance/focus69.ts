import type { Insight } from './types250'

type Candidate = { row: Insight; rank: number; size: bigint }

function priority(name: string, row: Insight) {
  const section = name.match(/^\s*(?:раздел\s*)?(\d+)\b/i)?.[1]
  const negative = row.amount !== null && row.amount < 0n
  if (!row.action.trim() || row.status === 'hold' || row.status === 'model') return null
  if (section === '28') {
    if (!negative || row.store || row.sku) return null
    return /резерв/i.test(row.title) ? 1 : 0
  }
  if (!row.store?.trim() || /черновик/i.test(row.title)) return null
  if (section === '33') return negative ? 2 : null
  if (row.status === 'fact' && negative) {
    if (/^(вклад после себестоимости|отрицательный вклад|цена и расходы|вклад SKU|вклад$)/i.test(row.title)) return 3
    if (/вклад снизился|снижение вклада|падение|изменение вклада|вклад магазина: изменение/i.test(row.title)) return 4
  }
  if (/(?:^|\s)срочн|просроч|сегодня|немедленно/i.test([name, row.group, row.title, row.action].join(' '))) return 5
  return null
}

function compare(a: Candidate, b: Candidate) {
  if (a.rank !== b.rank) return a.rank - b.rank
  if (a.size !== b.size) return a.size > b.size ? -1 : 1
  return (a.row.store ?? '').localeCompare(b.row.store ?? '') ||
    (a.row.sku ?? '').localeCompare(b.row.sku ?? '') || a.row.title.localeCompare(b.row.title)
}

export function focus69(sections: { name: string; rows: Insight[] }[]): Insight[] {
  const selected = new Map<string | undefined, Candidate>()
  for (const { name, rows } of sections) {
    for (const row of rows) {
      const rank = priority(name, row)
      if (rank === null) continue
      const value = row.amount ?? 0n
      const candidate = { row, rank, size: value < 0n ? -value : value }
      const key = rank < 2 ? undefined : row.store
      const old = selected.get(key)
      if (!old || compare(candidate, old) < 0) selected.set(key, candidate)
    }
  }
  return [...selected.values()].sort(compare).map(({ row }) => ({ ...row }))
}
