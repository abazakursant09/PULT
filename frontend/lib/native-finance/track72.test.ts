import { write66 } from './cost66'
import { products66 } from './products66'
import { track72 } from './track72'
import type { Product66 } from './margin66'
import type { PulseShop } from './types'
import type { Insight } from './types250'

const memory = new Map<string, string>()
const disk = {
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => { memory.set(key, value) },
}
const day = (n: number) => '2026-01-0' + n + '/2026-01-0' + n
function sample(n: number, amount: number, scope = 'user-A', id = 'store') {
  const item: Product66 = { sku: '001', period: day(n), amount, qty: 2, sales: 5000,
    complete: true, missing: [], detail: 'Начисления', refs: ['Акт 7'] }
  const shop: PulseShop = { id, label: 'Тест', market: 'ozon', costScope: scope, revision: 'r' + n,
    periods: [day(n - 1), day(n)], count: n, lines: [], suggestions: {} }
  return { ...shop, items66: [item] }
}
function sections(shop: PulseShop, cost = 100n) {
  write66(disk, shop, '001', cost)
  const list = Array.from({ length: 22 }, () => ({ name: '', rows: [] as Insight[] }))
  list[21] = { name: 'Расчёт по товару', rows: products66([shop], disk) }
  return list
}
function held(rows: Insight[]) {
  if (!rows.length || rows.some(r => r.status !== 'hold' || r.amount !== null)) throw Error('Нельзя подтверждать изменение')
}
function delta(rows: Insight[], expected: bigint) {
  if (rows.length !== 1 || rows[0].status !== 'fact' || rows[0].amount !== expected ||
      rows[0].store !== 'store' || rows[0].sku !== '001' || !rows[0].detail.includes('Причина изменения не установлена'))
    throw Error('Неверная сверка вклада')
}

const a = sample(2, 1000), b = sample(3, 1123)
held(track72([a], sections(a), disk))
const initial = memory.size
held(track72([a], sections(a), disk))
if (memory.size !== initial) throw Error('Повтор создал новую базу')
held(track72([b], sections(b)))
held(track72([b, b], sections(b), disk))
const repeated = sections(b)
repeated[21].rows.push({ ...repeated[21].rows[0] })
held(track72([b], repeated, disk))
held(track72([{ ...b, revision: a.revision }], sections(b), disk))
const otherUser = sample(3, 999, 'user-B'), otherStore = sample(3, 999, 'user-A', 'other')
held(track72([otherUser], sections(otherUser), disk))
held(track72([otherStore], sections(otherStore), disk))
delta(track72([b], sections(b), disk), 123n)
delta(track72([b], sections(b), disk), 123n)
delta(track72([b], sections(b), { ...disk, setItem() { throw Error('Повтор не должен писать') } }), 123n)
held(track72([a], sections(a), disk))

const c = sample(4, 1123), d = sample(5, 1000), gap = sample(7, 999)
held(track72([c], sections(c, 110n), disk))
delta(track72([d], sections(d, 110n), disk), -123n)
held(track72([gap], sections(gap, 110n), disk))
const last = sample(8, 999)
const stale = sections(last, 110n)
stale[21].rows[0].amount = 123n
held(track72([last], stale, disk))
held(track72([last], sections(last, 110n), { ...disk, setItem() { throw Error('Нет места') } }))
delta(track72([last], sections(last, 110n), disk), 0n)

const june = '2026-06-01/2026-06-30', july = '2026-07-01/2026-07-31', august = '2026-08-01/2026-08-31'
function monthly(previous: string, current: string, first: number, second: number) {
  const base = sample(2, first, 'monthly')
  const product = { ...base.items66[0], period: current }
  return { ...base, revision: current, periods: [previous, current],
    items66: [product, { ...product, sku: '002', amount: second }] }
}
const julyShop = monthly(june, july, 1000, 2000)
held(track72([julyShop], sections(julyShop), disk))
write66(disk, julyShop, '002', 150n)
held(track72([julyShop], sections(julyShop), disk))
const augustShop = monthly(july, august, 1101, 1901)
const augustRows = sections(augustShop)
for (let i = 0; i < 3; i++) {
  const cards = track72([augustShop], augustRows, disk)
  if (cards.length !== 2 || !cards.every(r => r.status === 'fact') ||
      cards.find(r => r.sku === '001')?.amount !== 101n || cards.find(r => r.sku === '002')?.amount !== -99n)
    throw Error('Июль сохранён для двух SKU, август одинаков при рендере и экспорте')
}
