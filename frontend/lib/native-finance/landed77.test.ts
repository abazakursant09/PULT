import { landed77 } from './landed77'
import { formatDriverMoney as rub } from './money'
import type { Supply77 } from './suppliers77'

const a: Supply77 = {
  sku: '001', period: '2026-05', lot: 'L1', supplier: 'Север', price: 101, units: 6,
  short: 1, defects: 1, freight: 35, credit: 20, delay: 2, returns: 1, loss: 17,
  budget: 5000, need: 20, net: 200, target: 10, capacity: 50, refs: ['Акт 1', 'Акт 1', 'ТТН 2'],
}
const old = { ...a, period: '2026-04', refs: ['Архив'] }
const rows = landed77([old, a, { ...a, lot: 'L2', loss: 16 }, { ...old, sku: '002' }], 'shop')
const first = rows[0]
if (rows.length !== 3 || first.store !== 'shop' || first.sku !== '001' || first.status !== 'fact' ||
    first.amount !== 160n || rows[1].amount !== 159n || rows[2].sku !== '002' ||
    !first.title.includes('Север') || !first.title.includes('L1') || first.detail.includes('Архив'))
  throw Error('Партии последнего периода каждого SKU и округление только после деления')
for (const text of ['2026-05', 'годных: 4', rub(606n), rub(35n), rub(20n), rub(17n), rub(638n),
  rub(160n), ' Источник: Акт 1; ТТН 2']) {
  if (!first.detail.includes(text)) throw Error('Нет разбивки: ' + text)
}
for (const change of [{ short: 5 }, { defects: 6 }, { freight: 0.5 }, { credit: -1 }, { units: 0 }]) {
  const [item] = landed77([{ ...a, ...change }], 'shop')
  if (item.amount !== null || item.status !== 'hold') throw Error('Нет основания для цены')
}
const price = Number.MAX_SAFE_INTEGER
if (landed77([{ ...a, price, freight: 0, credit: 0, loss: 0 }], 'shop')[0].amount !==
    (BigInt(price) * 6n + 2n) / 4n) throw Error('Точность больших сумм')
if (landed77([], 'shop').length) throw Error('Пустой ввод')
