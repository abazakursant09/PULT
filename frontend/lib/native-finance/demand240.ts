import { formatDriverMoney, roundDriverDivision } from './money'
import { normalize } from './normalize237'
import type { PulseShop } from './types'
import type { Row236 } from './types236'

// Compare ratios before rounding either observed average.
function change(current: bigint, previous: bigint): string {
  if (current === previous) return '0%'
  const sign = current > previous ? '+' : '−'
  const delta = current > previous ? current - previous : previous - current
  const bps = roundDriverDivision(delta * 10000n, previous)
  if (!bps) return sign + '<0,01%'
  const fraction = String(bps % 100n).padStart(2, '0').replace(/0+$/, '')
  return sign + String(bps / 100n) + (fraction ? ',' + fraction : '') + '%'
}

export function demand(shop: PulseShop, row: Row236): string {
  const item = row?.item
  if (!row?.ready || !item || item.direct || item.net !== false || item.pair?.length !== 2) return ''
  for (const p of item.pair) {
    if (!p || p.refunds !== 0 || p.previous !== 0 || p.current !== 0 ||
        !Number.isSafeInteger(p.sales) || p.sales <= 0 || !Number.isSafeInteger(p.qty) || p.qty <= 0) return ''
  }
  let periods: ReturnType<typeof normalize>
  try {
    periods = normalize(shop.periods, [])
  } catch {
    return ''
  }
  const [a, b] = item.pair
  const q1 = BigInt(a.qty), q2 = BigInt(b.qty)
  const s1 = BigInt(a.sales), s2 = BigInt(b.sales)
  const first = formatDriverMoney(roundDriverDivision(s1, q1))
  const last = formatDriverMoney(roundDriverDivision(s2, q2))
  const price = change(s2 * q1, s1 * q2)
  const pace = change(q2 * BigInt(periods.beforeDays), q1 * BigInt(periods.afterDays))
  return 'Средняя цена до удержаний: ' + first + ' → ' + last + ' (' + price +
    '). Продано единиц в день: ' + pace +
    '. По двум периодам нельзя отделить влияние цены от других факторов или оценить эластичность спроса.'
}
