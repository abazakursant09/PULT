import { audit63 } from './audit63'
import { freight } from './freight239'
import { guard, save240 } from './guard240'
import { journal, remember, type Disk } from './journal241'
import { verify62 } from './verify62'
import type { ProfitSku, PulseShop } from './types'
import type { Row236 } from './types236'
import type { Context } from './types250'

const memory = new Map<string, string>()
const disk: Disk = {
  getItem: key => memory.get(key) ?? null,
  setItem: (key, value) => { memory.set(key, value) },
}
const period = (n: number) => '2026-01-0' + n + '/2026-01-0' + n
const data = (delivery: number, other: number) => ({
  qty: 10, sales: 10000, fee: 0, delivery, ads: 1000, other, refunds: 0, current: 0, previous: 0,
})
const samples = [data(1000, 0), data(2000, 0), data(1000, 200), data(2000, 200), data(1000, 1400)]

function step(day: number, select = false, scope = 'test', next = day + 1): Context {
  const pair: ProfitSku['pair'] = [samples[day - 1], samples[day]]
  const item: ProfitSku = { sku: '001', unit: 'шт', net: false, pair }
  const shop: PulseShop = { id: 'store', costScope: scope, label: 'Тест', market: 'ozon',
    periods: [period(day), period(next)], revision: String(day), count: 2, lines: [], suggestions: {}, profitBasis: [item] }
  const amount = (p: typeof samples[number]) => BigInt(p.sales - p.ads - p.delivery - p.other) - 5000n
  const row: Row236 = { item, ready: true, cost: 500n, beforeCost: 500n, before: amount(pair[0]), after: amount(pair[1]) }
  const option = freight(row)
  const chosen = select && option ? guard(shop, row, [option]).preferred : null
  if (select && (!chosen || chosen.base !== 1000n)) throw Error('Нет выбранного плана доставки')
  if (!remember(disk, shop, row, chosen ? save240(shop, row, chosen) : undefined)) throw Error('План не сохранён')
  return { shops: [shop], entries: [journal(shop, row, disk).entry], snapshot: null, goal: null }
}

function held(ctx: Context) {
  const cards = audit63(ctx)
  if (!cards.length || cards.some(c => c.status !== 'hold' || c.amount !== null)) throw Error('Рано оценивать точность')
}

held(step(1, true))
const one = step(2)
if (verify62(one)[0].amount !== 800n) throw Error('Первое изменение вклада')
const first = audit63(one)
if (first[0].amount !== 200n || first[1].status !== 'hold') throw Error('Одна проверка не доказывает повторяемость')
const pending = step(3, true)
if (audit63(pending)[0].amount !== 200n) throw Error('Новый выбор не отменяет историю')
const two = step(4)
if (verify62(two)[0].amount !== -200n || two.entries[0].outcomes.length !== 2) throw Error('Вторая сверка')
for (const ctx of [two, step(4)]) {
  const cards = audit63(ctx)
  if (cards.length !== 2 || cards.some(c => c.store !== 'store' || c.sku !== '001' || !c.title.includes('Доставка')))
    throw Error('Повтор отчёта не должен удваивать результаты')
  if (cards[0].amount !== 700n || !cards[0].detail.includes('0 из 2')) throw Error('Ошибка: (200 + 1200) / 2')
  if (cards[1].amount !== null || !cards[1].detail.includes('1 из 2') || !cards[1].detail.includes('Причина не установлена'))
    throw Error('Изменение вклада не доказывает эффект рекомендации')
}
step(1, false, 'proposal')
held(step(2, false, 'proposal'))
step(1, true, 'gap')
held(step(2, false, 'gap', 4))
step(1, true, 'miss')
samples[2] = data(1100, 200)
held(step(2, false, 'miss'))
