import { stock } from './stock236'
import type { ProfitSku, PulseShop } from './types'
import type { Row236 } from './types236'

function item(sku: string, qty: number, reserved = 0, asOf = '2024-02-29'): ProfitSku {
  return { sku, assortment: { asOf, stock: qty, reserved, incoming: 999 } } as ProfitSku
}

function shop(id: string, ...profitBasis: ProfitSku[]): PulseShop {
  return { id, label: id, profitBasis } as PulseShop
}

function row(item: ProfitSku, cost: bigint | null): Row236 {
  return { item, ready: true, before: BigInt(0), after: BigInt(0), cost }
}

function unknown(shops: PulseShop[], values: Record<string, Row236[]>): void {
  const result = stock(shops, values)
  if (result.amount !== null || result.date !== null || !result.missing.length) {
    throw new Error('Нельзя показывать неполную стоимость остатков.')
  }
}

const a = item('001', 10, 4)
const b = item('002', 3, 3)
const c = item('001', 1)
const first = shop('А', a, b)
const second = shop('Б', c)
const values = { А: [row(b, BigInt(20)), row(a, BigInt(101))], Б: [row(c, BigInt(5))] }
const result = stock([first, second], values)
if (result.amount !== 1075 || result.date !== '2024-02-29' || result.missing.length) {
  throw new Error('Проверьте резерв, товар в пути и сопоставление себестоимости.')
}
const empty = item('003', 0)
if (stock([shop('А', empty)], { А: [row(empty, BigInt(10))] }).amount !== 0) {
  throw new Error('Подтверждённый нулевой остаток допустим.')
}

unknown([], {})
unknown([shop('А')], {})
unknown([first, second], { А: values.А })
unknown([first, first], values)
unknown([shop('А', a, c)], { А: [row(a, BigInt(1)), row(c, BigInt(1))] })
unknown([first], { А: [row(a, BigInt(1)), row(a, BigInt(1))] })
unknown([second], { Б: [row({ ...c }, BigInt(5))] })
unknown([second], { Б: [row(c, null)] })
unknown([second], { Б: [{ ...row(c, BigInt(5)), ready: false }] })
unknown([shop('А', a)], { А: [row(a, BigInt(Number.MAX_SAFE_INTEGER))] })
for (const bad of [item('004', 1, 2), item('004', -1), item('004', 1, 0, '2024-02-30'),
  item('004', 1, 0, '2024-03-01'), { ...c, assortment: null }]) {
  unknown([first, shop('Б', bad)], { А: values.А, Б: [row(bad, BigInt(10))] })
}
