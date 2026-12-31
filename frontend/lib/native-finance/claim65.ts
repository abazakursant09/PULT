import { claims } from './claims238'
import { formatDriverMoney as rub } from './money'
import type { PulseShop } from './types'
import type { Context, Insight } from './types250'

type Case = {
  status: 'open' | 'closed' | 'review' | 'hold'
  sku?: string | null; label?: string; reason?: string; ref?: string; refs?: string[]
  outstanding?: number | null; paid?: number | null; loss?: number | null
  case?: string | null; order?: string | null; missing?: number | null
}
type Register = { items: Case[]; error?: string }
type Shop = PulseShop & {
  losses218?: Register; returns219?: Register
  receipts216?: { sku: string; batch: string; refs?: string[]
    recovery217?: { state: Case['status']; outstanding?: number | null; reason?: string } }[]
}
type Source = { row: Case; kind: 'loss' | 'return' | 'batch'; id?: string; error?: string }
const text = (s: unknown) => typeof s === 'string' ? s.trim() : ''
const valid = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0

function inspect(shop: Shop): Insight[] {
  const sources: Source[] = []
  for (const row of shop.losses218?.items ?? []) {
    sources.push({ row, kind: 'loss', id: text(row.case), error: shop.losses218?.error })
  }
  for (const row of shop.returns219?.items ?? []) {
    sources.push({ row, kind: 'return', id: text(row.order), error: shop.returns219?.error })
  }
  for (const lot of shop.receipts216 ?? []) {
    const rec = lot.recovery217
    if (rec) sources.push({ kind: 'batch', id: text(lot.batch), row: {
      sku: lot.sku, refs: lot.refs, status: rec.state, outstanding: rec.outstanding, reason: rec.reason,
    } })
  }

  // A repeated case or shared evidence cannot prove two independent balances.
  const counts = new Map<string, number>()
  const records = sources.map(({ row, kind, id, error }) => {
    const sku = text(row.sku) || undefined
    const refs = [...new Set([row.ref, ...(Array.isArray(row.refs) ? row.refs : [])].map(text).filter(Boolean))]
    const keys = refs.map(ref => 'ref:' + ref)
    if (id) keys.push(JSON.stringify([kind, kind === 'loss' ? null : sku, id]))
    for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1)
    return { row, kind, id, error, sku, refs, keys }
  })
  const result: Insight[] = []
  const reported = new Set<string>()
  for (const { row, kind, id, error, sku, refs, keys } of records) {
    if (row.status === 'closed' || (kind !== 'loss' && row.status === 'review')) continue
    const duplicate = keys.find(k => counts.get(k)! > 1)
    if (duplicate && reported.has(duplicate)) continue
    if (duplicate) reported.add(duplicate)
    const label = kind === 'batch' ? 'Приёмка · партия ' + id :
      kind === 'return' ? 'Возврат · заказ ' + id : [row.label, id].filter(Boolean).join(' · ') || 'Недостача'
    const scope = { group: 'Разбор', store: shop.id, sku }
    const detail = [label, error || row.reason, ...refs].filter(Boolean).join(' · ')
    if (row.status === 'review' && !duplicate && !error && refs.length) {
      result.push({ ...scope, title: 'Проверить основание операции', status: 'check', amount: null,
        detail: detail + '. Строка отчёта не доказывает недоплату.',
        action: 'Сопоставьте номер операции с актом, выплатой и сторно. Не распределяйте сумму по товарам.' })
      continue
    }
    const n = row.outstanding
    let verified = !error && !duplicate && refs.length > 0 && row.status === 'open' && valid(n) && n > 0
    if (verified && kind === 'loss') {
      const [finding] = claims({ ...shop, losses218: { items: [{ ...row, refs }] } } as Shop, [])
      verified = finding?.level === 'confirmed' && valid(row.loss) && valid(row.paid) &&
        row.loss - row.paid === n
    } else if (kind !== 'loss') {
      verified = verified && !!sku && !!id && (kind === 'batch' ||
        (!!text(row.ref) && valid(row.paid) && valid(row.missing) && row.missing > 0))
    }
    if (!verified || !valid(n)) {
      result.push({ ...scope, title: duplicate ? 'Повтор основания претензии' : 'Остаток не подтверждён',
        status: 'hold', amount: null, detail,
        action: 'Сверьте номер случая, акт, сумму ущерба и выплаты с учётом сторно.' })
      continue
    }
    result.push({ ...scope, title: 'Непокрытый остаток компенсации', status: 'fact', amount: BigInt(n),
      detail: detail + '. Остаток ' + rub(BigInt(n)) + '. Это не подтверждение долга площадки.',
      action: 'Проверьте последние выплаты и срок обращения. Приложите акт и ссылки на операции.' })
  }
  return result
}

export function claim65(ctx: Context): Insight[] {
  const counts = new Map<string, number>()
  for (const shop of ctx.shops) counts.set(shop.id, (counts.get(shop.id) ?? 0) + 1)
  return ctx.shops.flatMap(shop => text(shop.id) && counts.get(shop.id) === 1 ? inspect(shop) : [])
}
