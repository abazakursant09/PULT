import type { Insight } from './types250'

const checks = [
  'После обязательных платежей остаток не ниже нуля.',
  'Сверьте отклонение вклада от плана по указанным строкам до копейки.',
  'В следующем равном периоде проверьте, вышел ли вклад SKU хотя бы в ноль.',
  'В следующем равном периоде проверьте, прекратилось ли снижение вклада SKU.',
  'После платежей должен сохраниться весь резерв.',
  'После изменения цены сравните вклад и выкупы за равные периоды.',
  'Сравните расходы на рекламу и вклад SKU за равные периоды.',
  'В следующем равном периоде сравните прогноз спроса с выкупами в штуках.',
]

function priority(section: number, row: Insight) {
  const { amount, status, title } = row
  if (status === 'hold' || typeof amount !== 'bigint' || amount === 0n ||
      !row.action.trim() || /черновик/i.test(title)) return null
  if (section === 28) {
    if (row.store || row.sku || amount >= 0n || status === 'model') return null
    return /резерв/i.test(title) ? 4 : 0
  }
  if (!row.store?.trim() || !row.sku?.trim()) return null
  if (section === 33) return amount < 0n && status !== 'model' ? 1 : null
  if (section >= 39 && section <= 41) return section - 34
  if (status !== 'fact' || amount >= 0n) return null
  if (section === 37) return 2
  if (section === 38) return 3
  if (/^(вклад после себестоимости|отрицательный вклад|цена и расходы)/i.test(title)) return 2
  if (/вклад снизился|снижение вклада|падение вклада|изменение вклада/i.test(title)) return 3
  return null
}

export function daily70(sections: { name: string; rows: Insight[] }[]): Insight[] {
  const candidates: { row: Insight; rank: number; size: bigint }[] = []
  sections.forEach(({ name, rows }, index) => {
    const number = name.match(/^\s*(?:раздел\s*)?(\d+)\b/i)
    const section = number ? Number(number[1]) : index
    for (const row of rows) {
      const rank = priority(section, row)
      if (rank === null || row.amount === null) continue
      candidates.push({ row, rank, size: row.amount < 0n ? -row.amount : row.amount })
    }
  })
  candidates.sort((a, b) => a.rank - b.rank || (a.size === b.size ? 0 : a.size > b.size ? -1 : 1))
  const result: Insight[] = []
  const seen = new Set<string>()
  for (const { row, rank } of candidates) {
    const key = row.store ? JSON.stringify([row.store, row.sku]) : 'cash'
    if (seen.has(key)) continue
    seen.add(key)
    const criterion = 'Проверка: ' + checks[rank]
    result.push({ ...row, action: /в следующем равном периоде/i.test(row.action)||row.action.includes(criterion) ? row.action : row.action + ' ' + criterion })
    if (result.length === 3) break
  }
  return result
}
