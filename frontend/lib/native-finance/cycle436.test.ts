import { board250 } from './board250'
import { digest } from './home236'
import { bookKey, journal, remember, type Disk } from './journal241'
import type { ProfitPeriod, ProfitSku, PulseShop } from './types'
import type { Row236 } from './types236'
import type { Saved } from './types240'

const periods = [1, 2, 3, 4, 5].map(n => {
  const day = '2026-02-0' + n
  return day + '/' + day
})
const data: ProfitPeriod[] = [3000, 6000, 3000, 3500, 4000].map(ads => ({
  qty: 10, sales: 100000, fee: 10000, delivery: 7000, ads, other: 0,
  refunds: 0, previous: 0, current: 0,
}))
const contribution = (p: ProfitPeriod) => BigInt(p.sales - p.fee - p.delivery - p.ads - p.other - 50000)

function windowAt(i: number, id = 'shop-01', previous = data[i]) {
  const item: ProfitSku = { sku: '001', unit: 'шт', net: false, pair: [previous, data[i + 1]] }
  const shop: PulseShop = {
    id, label: id, market: 'ozon', costScope: 'synthetic', periods: periods.slice(i, i + 2),
    count: 2, revision: 'r' + i, lines: [], suggestions: {}, profitBasis: [item],
  }
  const row: Row236 = { item, ready: true, before: contribution(previous),
    after: contribution(data[i + 1]), cost: 5000n }
  return { shop, row }
}

function memory(): Disk {
  const values = new Map<string, string>()
  return { getItem: k => values.get(k) ?? null, setItem: (k, value) => { values.set(k, value) } }
}

type Window = ReturnType<typeof windowAt>
function board({ shop, row }: Window, disk: Disk) {
  const values = { [shop.id]: [row] }
  return board250(digest([shop], values, null), values, null, null, disk)
}

function check(ok: boolean, message: string): void {
  if (!ok) throw new Error(message)
}

const first = windowAt(0)
const next = windowAt(1)
const disk = memory()
const plan: Saved = {
  scope: 'synthetic', store: first.shop.id, market: first.shop.market, sku: '001', unit: 'шт',
  period: periods[1], basis: JSON.stringify(data[1]), after: '27000',
  kind: 'ads', target: '3000', gain: '3000', threshold: 10,
}
for (let i = 0; i < 2; i++) {
  check(remember(disk, first.shop, first.row, plan), 'Не сохранено решение.')
}
const initial = journal(first.shop, first.row, disk)
check(initial.plans.length === 1 && initial.entry.points.length === 2 &&
  initial.entry.outcomes.length === 0, 'Повтор решения или преждевременный результат.')

function verified(w: Window, storage: Disk): void {
  const entry = journal(w.shop, w.row, storage).entry
  const result = board(w, storage)
  const history = result.lines.filter(l => l.group === 'История' && l.sku === '001')
  for (const outcomes of [entry.outcomes, result.entries[0]?.outcomes]) {
    check(outcomes?.length === 1 && outcomes[0].period === periods[2] && outcomes[0].kind === 'ads' &&
      outcomes[0].expected === 3000n && outcomes[0].actual === 3000n, 'Неверная сверка следующего окна.')
  }
  check(history.length === 1 && history[0].amount === 3000n && history[0].store === 'Ozon · ' + w.shop.label,
    'Доска потеряла сумму или магазин.')
}

// Собираем все нарушения, чтобы первый дефект не скрыл другие сценарии.
const failures: string[] = []
function blocked(w: Window, storage: Disk, reason: string): void {
  let outcome = false
  try {
    outcome = journal(w.shop, w.row, storage).entry.outcomes.length !== 0
  } catch (error) {
    if (!(error instanceof Error) || !/истори|решени|период/i.test(error.message)) throw error
  }
  const result = board(w, storage)
  if (outcome || result.entries.some(e => e.outcomes.length) ||
      result.lines.some(l => l.group === 'История' && (l.amount !== null || l.status === 'fact'))) {
    failures.push(reason)
  }
}

blocked(first, disk, 'результат до нового периода')
verified(next, disk)
remember(disk, next.shop, next.row)
verified(next, disk)
const corrected = windowAt(1, first.shop.id, { ...data[1], fee: 10100, delivery: 6900 })
blocked(corrected, disk, 'подмена исходных статей при неизменном вкладе')
remember(disk, corrected.shop, corrected.row)
blocked(corrected, disk, 'повтор после исправления базы')
const other = windowAt(1, 'shop-02')
blocked(other, disk, 'перенос решения в другой магазин')
check(journal(other.shop, other.row, disk).plans.length === 0, 'Чужой план в журнале.')

// Обе даты решения уже вне текущей пары: проверяем именно сохранённую историю.
const later = windowAt(3)
const facts = data.map((p, i) => ({ period: periods[i], data: p, unit: 'шт', net: false }))
function archived(rows: typeof facts): Window {
  const shop = { ...later.shop, archive253: { '001': rows } }
  return { ...later, shop }
}
const key = bookKey(first.shop, first.row)!
function history(): Disk {
  const storage = memory()
  remember(storage, first.shop, first.row, plan)
  remember(storage, next.shop, next.row)
  return storage
}
verified(archived(facts), history())
blocked(archived([...facts, facts[1]]), history(), 'конфликт периодов архива')
const revoked = archived(facts.slice(2))
const storage = history()
blocked(revoked, storage, 'отозванная база решения')
remember(storage, revoked.shop, revoked.row)
blocked(later, storage, 'возврат отозванной базы после сохранения без архива')

const changed = history()
const book = JSON.parse(changed.getItem(key)!)
book.samples.find((s:{period:string})=>s.period===periods[2]).contribution = '99999'
changed.setItem(key, JSON.stringify(book))
blocked(archived(facts), changed, 'подмена вклада при неизменной строке архива')
const conflict = history()
const duplicate = JSON.parse(conflict.getItem(key)!)
duplicate.samples.push({ ...duplicate.samples.find((s:{period:string})=>s.period===periods[2]), contribution: '1' })
conflict.setItem(key, JSON.stringify(duplicate))
blocked(archived(facts), conflict, 'две разные суммы за один период')

if (failures.length) throw new Error('Ложный результат: ' + failures.join('; '))
