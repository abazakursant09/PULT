import { audit } from './audit237'
import { totals } from './totals236'
import type { ProfitPeriod, PulseLine, PulseShop } from './types'

function check(ok: boolean): void {
  if (!ok) throw new Error('Неверная сверка итогов текущего периода.')
}

function line(key: string, after: number): PulseLine {
  return { key, after, before: 999, title: key, ref: 'Строка ' + key, times: 1, basis: [], points: [] }
}

const p: ProfitPeriod = { sales: 900, refunds: 0, fee: 20, delivery: 100, ads: 200,
  other: 0, qty: 1, previous: 0, current: 0 }
const shop: PulseShop = {
  id: 'one', label: 'Тест', market: 'ozon', revision: '1', count: 2, suggestions: {},
  periods: ['А', 'Б'], lines: [line('delivery', 99), line('ads:net', 321), line('ads:a', 321)],
  profitBasis: [{ sku: '01', unit: 'шт', net: false, pair: [p, p] }],
}
const metrics = totals(shop)
const snapshot = JSON.stringify([shop, metrics])
const actions = audit(shop, metrics)
check(actions.length === 2 && actions[0].id !== actions[1].id)
check(actions.every(a => a.priority === 2 && a.tab === 5 && !/потер|убыт/i.test(a.detail)))
check(actions[0].amount === 1 && actions[0].detail.includes('0,01 ₽') &&
  actions[0].detail.includes('Строка delivery'))
check(actions[1].amount === 121 && actions[1].detail.includes('Строка ads:net'))
check(JSON.stringify([shop, metrics]) === snapshot)

const matching = [line('delivery', 100), line('ads:net', 200), line('ads:extra', 999)]
check(audit({ ...shop, lines: matching }, metrics).length === 0)
const past=audit({...shop,lines:[{...matching[0],before:101}]},metrics,'before')
check(past.length===1&&past[0].amount===1&&past[0].detail.includes('А: итог'))
check(audit({ ...shop, lines: [line('ads:a', 90)] }, metrics).length === 0)
check(audit({ ...shop, profitBasis: [] }, metrics).length === 0)
check(audit({ ...shop, partial: { period: 'Б', rows: [] } }, metrics).length === 0)
check(audit({ ...shop, lines: [...shop.lines, line('delivery', 99)] }, metrics).length === 1)
check(audit(shop, [...metrics, ...metrics]).length === 0)
