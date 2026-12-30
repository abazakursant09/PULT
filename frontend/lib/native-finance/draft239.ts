import { back } from './back238'
import { claims } from './claims238'
import { formatDriverMoney } from './money'
import type { PulseShop } from './types'
import type { Row236 } from './types236'
import type { Finding } from './types238'
import type { Choice } from './types239'

export function draft(shop: PulseShop, f: Finding): string | null {
  if (f.level !== 'confirmed' || (f.kind !== 'claims' && f.kind !== 'back') ||
      !shop.id?.trim() || !shop.label?.trim() || !f.sku?.trim() || !f.ref?.trim() ||
      !Number.isSafeInteger(f.amount) || f.amount <= 0) return null

  // Only open evidence can qualify; SKU comparison rows produce signals, not proof.
  const rows: Row236[] = []
  let current: Finding[]
  try {
    current = f.kind === 'claims' ? claims(shop, rows) : back(shop, rows)
  } catch {
    return null
  }
  const matches = current.filter(r => r.id === f.id)
  const verified = matches[0]
  if (matches.length !== 1 || verified.level !== 'confirmed' || verified.kind !== f.kind ||
      verified.sku !== f.sku || verified.ref !== f.ref || verified.amount !== f.amount) return null

  const returns = verified.kind === 'back'
  const request: Pick<Choice, 'title' | 'detail' | 'target'> = {
    title: returns ? 'Сверка остатка по возвратам' : 'Сверка остатка по недостаче',
    detail: returns
      ? 'Просим сверить оприходование товара и возмещения по каждому возврату.'
      : 'Просим сверить недостачу с учётом восстановленного товара и возмещений.',
    target: BigInt(verified.amount),
  }
  return [
    request.title,
    `Магазин: ${shop.label} (${shop.id}). SKU: ${verified.sku}.`,
    `Основание: ${verified.ref}.`,
    `Непокрытый остаток по нашим данным: ${formatDriverMoney(request.target!)}.`,
    request.detail,
    'Просим в ответе подтвердить остаток или пояснить расхождения со ссылками на операции.',
  ].join('\n')
}
