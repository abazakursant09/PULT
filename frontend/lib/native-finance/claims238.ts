import type { PulseShop } from './types'
import type { Row236 } from './types236'
import type { Finding } from './types238'

type Loss = {
  status: 'open' | 'closed' | 'hold' | 'review'
  label: string
  sku?: string
  outstanding?: number
  reason: string
  refs: string[]
}
type Shop = PulseShop & { losses218?: { items: Loss[]; error?: string } }

export function claims(shop: PulseShop, rows: Row236[]): Finding[] {
  const findings: Finding[] = []
  const kind = 'claims'
  const report = (shop as Shop).losses218
  const items = report?.items ?? []
  const counts = new Map<string, number>()
  const sources = items.map(item => {
    const refs = [...new Set(item.refs.filter(ref => ref.trim()))].sort()
    const key = JSON.stringify(refs)
    if (refs.length) counts.set(key, (counts.get(key) ?? 0) + 1)
    return { refs, key }
  })
  const reported = new Set<string>()
  items.forEach((item, index) => {
    if (item.status === 'closed') return
    const sku = item.sku?.trim() || null
    const { refs, key } = sources[index]
    const repeated = (counts.get(key) ?? 0) > 1
    const duplicate = repeated || /повтор|дубл/iu.test(item.label + ' ' + item.reason)
    const ref = refs.join(' · ') || item.label
    if (duplicate) {
      if (repeated && reported.has(key)) return
      reported.add(key)
      findings.push({
        id: JSON.stringify([shop.id, kind, sku, 'repeat', refs, index]),
        kind, sku, level: 'signal', amount: 0, tab: 4, ref,
        title: 'Возможный повтор записи',
        detail: 'Сверьте номера операций и первичные документы. Повтор записи не доказывает двойное списание.',
      })
      return
    }
    const amount = item.outstanding
    if (report?.error || item.status !== 'open' || !refs.length || amount == null ||
        !Number.isSafeInteger(amount) || amount <= 0) return
    findings.push({
      id: JSON.stringify([shop.id, kind, sku, 'open', refs]),
      kind, sku, level: 'confirmed', amount, tab: 4, ref,
      title: 'Непокрытая недостача',
      detail: [item.label, item.reason, 'Сверьте остаток с последними возмещениями.'].filter(Boolean).join(' '),
    })
  })

  const basis = shop.profitBasis ? new Set(shop.profitBasis) : null
  const seen = new Set<string>()
  for (const { item } of rows) {
    const sku = item.sku
    if (!sku.trim() || (basis && !basis.has(item)) || seen.has(sku)) continue
    const [previous, current] = item.pair
    const amount = current.other - previous.other
    if (![previous.other, current.other, amount].every(Number.isSafeInteger) || amount <= 0) continue
    seen.add(sku)
    findings.push({
      id: JSON.stringify([shop.id, kind, sku, 'other']),
      kind, sku, level: 'signal', amount, tab: 1,
      title: 'Выросли прочие расходы по SKU',
      detail: 'Сверьте состав прочих расходов по операциям. Рост сам по себе не подтверждает ошибку списания.',
      ref: ['SKU ' + sku, shop.periods.join(' → ')].join(' · '),
    })
  }
  return findings
}
