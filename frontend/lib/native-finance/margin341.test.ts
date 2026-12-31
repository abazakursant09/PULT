import { margin341 } from './margin341'
import type { ProfitPeriod, ProfitSku, PulseShop } from './types'
import type { Entry } from './types250'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

const p = { qty: 4, sales: 4000, fee: 400, delivery: 300, ads: 200, other: 100,
  refunds: 0, previous: 0, current: 0 }
function entry(change: Partial<ProfitPeriod> = {}, cost = 500n, id = 'one'): Entry {
  const now = { ...p, ...change }
  const item: ProfitSku = { sku: '01', unit: 'шт', net: false, pair: [p, now] }
  const shop: PulseShop = { id, market: 'ozon', label: id, revision: '1', count: 2, lines: [],
    periods: ['2026-01-01/2026-01-07', '2026-01-08/2026-01-14'], suggestions: {}, profitBasis: [item] }
  const after = BigInt(now.sales + now.refunds - now.fee - now.delivery - now.ads - now.other) -
    BigInt(now.qty - now.current) * cost
  return { shop, row: { item, cost, before: 1000n, after, ready: true }, outcomes: [],
    points: [{ ...now, contribution: after, period: shop.periods[1], cost }] }
}
function run(...entries: Entry[]) {
  return margin341({ entries, shops: entries.map(e => e.shop), snapshot: null, goal: null })
}
function held(e: Entry) {
  const cards = run(e)
  check(cards.length === 1 && cards[0].status === 'hold' && cards[0].amount === null, 'Нужна сверка')
}

const sample = entry()
const credit=entry({other:-100})
check(run(credit)[0].amount===300n&&run(credit)[0].detail.includes('корректировка'),'Корректировка применяется один раз')
held({...credit,points:[]})
held({...credit,points:[{...credit.points[0],other:-101}]})
const cards = run(sample)
check(cards.length === 5 && cards.every(c => c.group === 'Разбор' && c.store === 'one' && c.sku === '01'),
  'Пять показателей SKU')
check(cards[0].amount === 250n && cards[1].detail.includes('25,00%') && cards[1].amount === null,
  'Вклад на единицу и доля в продажах')
check(cards[2].amount === 1000n && cards[3].amount === 750n &&
  cards[3].detail.includes('Доставка: 0,75 ₽'), 'Цена и затраты в копейках на единицу')
check(cards[4].detail.includes('Себестоимость') && cards[4].status === 'check', 'Крупнейшая статья не переплата')
const loss = run(entry({ ads: 2200 }))
check(loss[0].amount === -250n && loss[1].detail.includes('−25,00%') &&
  loss[4].detail.includes('Реклама'), 'Убыток и смена приоритета')
const returned = run(entry({ current: 1, refunds: -1000 }))
check(returned[0].amount === 167n && returned[1].detail.includes('16,67%') &&
  returned[2].amount === 1000n, 'Согласованный возврат учтён один раз')
const rounded = run(entry({ sales: 4002, fee: 2001 }))
check(rounded[2].amount === 1001n && rounded[4].detail.includes('Комиссия') &&
  !rounded[4].detail.includes('Себестоимость'), 'Ранжирование до округления')
check(run(entry({}, 10n ** 25n))[0].amount === 750n - 10n ** 25n, 'Без потери точности bigint')

for (const change of [{ previous: 1 }, { current: 1 }, { refunds: -500 }, { refunds: 10 },
  { current: 4, refunds: -4000 }, { qty: 0 }, { sales: 0 }, { fee: -1 }]) held(entry(change))
const net = entry()
net.row.item.net = true
held(net)
const partial = entry()
partial.shop.partial = { period: partial.shop.periods[1], rows: [
  { sku: '01', realization: '', realizationLabel: '', missing: ['Комиссия'] },
] }
held(partial)
const mismatch = entry()
mismatch.row.after += 1n
held(mismatch)
const notReady = entry()
notReady.row.ready = false
held(notReady)
check(run(sample, sample).length === 1 && run(sample, sample)[0].status === 'hold', 'Повтор строки')
check(run(sample, entry({}, 500n, 'two')).length === 10, 'Один SKU в разных магазинах')
