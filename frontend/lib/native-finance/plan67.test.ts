import { plan67 } from './plan67'
import type { Input67 } from './input67'

const row: Input67 = { store: 'А', sku: '001', period: '2026-08', net: 300n, previous: 800n,
  cost: 100n, qty: 2, sales: 1000n, ads: 50n, missing: [] }
const gain = { ...row, store: 'Б', previous: 0n, net: 2000n }
const loss = { ...row, sku: '002', net: -201n }
const gap = { ...row, sku: '003', net: null, missing: ['Доставка'] }
const input = [gap, gain, row, loss, { ...row }]
const plan = plan67(input)
if (plan.length !== 4 || plan[0].amount !== -1001n || plan[1].amount !== -500n ||
    plan[2].store !== 'Б' || plan[2].amount !== 2000n || input[0] !== gap)
  throw Error('Сначала крупнейшие снижения, без дублей, смешения магазинов и изменения входа.')
const fact = plan[1]
if (fact.status !== 'fact' || fact.sku !== '001' || fact.store !== 'А' ||
    !['2026-08', '8,00', '3,00', '−5,00', 'Причина не установлена'].every(s => fact.detail.includes(s)) ||
    !fact.action.includes('следующем') || !fact.action.includes('8,00') || !plan[0].action.includes('0,00'))
  throw Error('Нужны оба вклада, дельта и отдельный критерий проверки.')
if (plan[3].group === fact.group || !plan[3].action.includes('Доставка'))
  throw Error('Неполные данные отдельно, с указанием пробела.')
for (const sample of [[gap], [{ ...row, previous: null }], [{ ...row, cost: null }],
  [row, { ...row, net: 0n }], [row, { ...row, previous: null }]]) {
  const held = plan67(sample)
  if (held.length !== 1 || held[0].status !== 'hold' || held[0].amount !== null)
    throw Error('Нет сравнения без базы или при конфликте.')
}
const big = 10n ** 22n
if (plan67([{ ...row, previous: big, net: big + 1n }])[0].amount !== 1n ||
    plan67([{ ...row, previous: 0n, net: 0n, cost: 0n }])[0].amount !== 0n ||
    plan67([]).length) throw Error('Точность копеек, явный ноль и пустой план.')
