import { reported68 } from './settings68'
import type { Item68 } from './input68'
import type { PulseShop } from './types'

type Fill = Pick<Item68, 'stock' | 'incoming' | 'days'> & { refs: string[] }
type Position = {
  sku: string; market: string; balance?: number | null; stock?: number | null; incoming?: number | null
}
type ReportShop = PulseShop & {
  insightPeriods?: unknown
  signals?: {
    turnover?: { status: string; balances?: { sku: string; date: string; units: number }[] }
    portfolio?: { status: string; start: string; end: string; items: Position[] }
  }
}

function units(values: (number | null | undefined)[]): number | null {
  const present = values.filter((v): v is number => v != null)
  return present.length && present.every(v => Number.isSafeInteger(v) && v >= 0 && v === present[0])
    ? present[0] : null
}

export function fill69(shop: PulseShop, sku: string): Fill {
  const result: Fill = { stock: null, incoming: null, days: null, refs: [] }
  const source = shop as ReportShop
  if (!shop.id.trim() || !sku.trim() || source.insightPeriods != null ||
      !['ozon', 'yandex', 'wildberries'].includes(shop.market)) return result
  const period = shop.periods[shop.periods.length - 1]
  if (!/^\d{4}-\d\d-\d\d\/\d{4}-\d\d-\d\d$/.test(period)) return result
  const [start, end] = period.split('/')
  if (start > end || ![start, end].every(d => Number.isFinite(Date.parse(d)) &&
      new Date(d).toISOString().slice(0, 10) === d)) return result

  const { portfolio, turnover } = source.signals ?? {}
  const positions = portfolio?.status === 'ok' && portfolio.start === start && portfolio.end === end &&
    Array.isArray(portfolio.items) ? portfolio.items.filter(p => p.sku === sku) : []
  if (positions.length > 1 || (positions.length && positions[0].market !== shop.market)) return result
  const item = positions[0]
  const balances = turnover?.status === 'ok' && Array.isArray(turnover.balances)
    ? turnover.balances.filter(b => b.sku === sku && b.date === end) : []

  // WB closing quantities are not confirmed free stock. Never add two snapshots.
  if (shop.market !== 'wildberries' && balances.length <= 1) {
    const balance = balances.length && shop.periods.length === 2 ? reported68(source, sku) : balances[0]?.units
    if (!balances.length || balance != null) {
      result.stock = units([balance, item?.stock, item?.balance])
      if (result.stock !== null) {
        if (balance != null) result.refs.push('Остатки · ' + sku + ' · ' + end)
        if (item?.stock != null || item?.balance != null) result.refs.push('Портфель · остаток · ' + sku + ' · ' + end)
      }
    }
  }
  // Neither reserved units nor the unreceived remainder of receipts216 proves transit.
  result.incoming = units([item?.incoming])
  if (result.incoming !== null) result.refs.push('Портфель · в пути · ' + sku + ' · ' + end)
  // Portfolio days describe the sales window, not the time until payout.
  return result
}
