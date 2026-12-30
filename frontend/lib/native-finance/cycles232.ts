import { validateDocs, type Receipt } from './audit230'
import { control } from './control229'
import type { Record228 } from './ledger228'

// Property insertion order may differ after saving an otherwise identical receipt.
function fingerprint(row: Receipt): string {
  return JSON.stringify(row, (_, value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]))
  })
}

export function cycles(
  storage: Pick<Storage, 'length' | 'key' | 'getItem'>,
  scope: string,
  cycle: string,
  current: Record228[],
): { rows: Receipt[]; count: number } {
  if (!scope.trim() || scope.includes(':') || !cycle.trim()) {
    throw new Error('Не указан корректный владелец или цикл закупки.')
  }
  const prefix = 'orders228:' + scope + ':'
  const rows: Receipt[] = []
  const versions = new Map<string, string>()
  let count = 0

  function collect(history: Record228[]): void {
    const before = rows.length
    const confirmed: Receipt[] = control(history, 0).rows
    for (const row of confirmed) {
      if (!row.closed) continue
      const id = row.reference?.trim()
      if (id) {
        const key = JSON.stringify([row.order.name, id])
        const version = fingerprint(row)
        if (versions.has(key)) {
          if (versions.get(key) !== version) {
            throw new Error('В разных циклах найдены противоречивые версии заказа поставщика.')
          }
          continue
        }
        versions.set(key, version)
      }
      rows.push(row)
    }
    if (rows.length > before) count++
  }

  collect(current)
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i)
    if (!key?.startsWith(prefix)) continue
    const name = key.slice(prefix.length)
    if (!name.trim() || name === cycle || /:[a-f0-9]{64}$/i.test(name)) continue
    const raw = storage.getItem(key)
    if (raw === null) continue
    let history: Record228[]
    try {
      history = JSON.parse(raw)
    } catch {
      throw new Error('Не удалось прочитать журнал предыдущего цикла закупки.')
    }
    collect(history)
  }
  // Validate document identities across cycles without treating equal order
  // contents in different cycles as proof that they are the same purchase.
  validateDocs(rows)
  return { rows, count }
}
