import { strategy249 } from './strategy249'
import type { Entry, Context, Insight } from './types250'
import type { ProfitSku } from './types'

const period = '2026-02-01/2026-02-28'

function entry(market: string, sku: string, stock: number, contribution: bigint): Entry {
  const id = market + '-01'
  const p = { sales: 2000, refunds: 0, fee: 100, delivery: 100, ads: 100, other: 0,
    qty: 10, previous: 0, current: 0 }
  const item: ProfitSku = {
    sku, unit: 'шт', net: false, pair: [p, { ...p }],
    assortment: { asOf: '2026-02-28', stock, reserved: 1, incoming: 1,
      limit: 10, fixed: 0, pack: 1, minimum: 1, netUnit: 170, revenue: 2000,
      demand: 6, series: [5, 6, 7], supplierSku: 'A-01' },
  }
  const shop = {
    id, market, label: market, profitBasis: [item], periods: ['2026-01-04/2026-01-31', period],
    count: 1, revision: '1', lines: [], suggestions: {},
    center227: { links: [{ confirmed: true, market, store: id, sku, unit: 'шт', product: 'Чай' }] },
  }
  return { shop, row: { item, before: 700n, after: contribution, ready: true, cost: 100n },
    points: [], outcomes: [] }
}

function context(): Context {
  const entries = [entry('ozon', '001', 10, 700n), entry('yandex', '002', 1, 300n)]
  return { entries, shops: entries.map(e => e.shop), goal: 900n,
    snapshot: { stamp: 'demo', period, safe: 250, gap: 0, net: 600, missing: [] } }
}

function find(rows: Insight[], title: string): Insight {
  const row = rows.find(r => r.title.startsWith(title))
  if (!row || !row.detail || !row.action) throw new Error('Нет проверки: ' + title)
  return row
}

function check(ok: boolean, message: string): void {
  if (!ok) throw new Error(message)
}

const facts = strategy249(context())
check(find(facts, 'Вклад всех').amount === 1000n, 'Сводный вклад должен учитывать каждый магазин один раз.')
check(find(facts, 'Один товар').amount === 1000n, 'Подтверждённая связь объединяет разные SKU.')
check(find(facts, 'Размещение').action.includes('3 шт'), 'Нельзя перемещать резерв или товар в пути.')
check(find(facts, 'Общий бюджет').amount === 200n, 'Заказ не должен превышать общий лимит.')
check(find(facts, 'Отклонение').amount === -300n, 'Цель сравнивается с чистой прибылью, не со вкладом.')
check(find(facts, 'Рост').amount === 100n && find(facts, 'Снижение').amount === -100n,
  'Рост и снижение — отдельные условные сценарии.')

const mismatch = context()
mismatch.shops[1].periods = ['2026-02-01/2026-02-28', '2026-03-01/2026-03-28']
check(strategy249(mismatch).every(r => r.status === 'hold'), 'Нельзя смешивать периоды.')
const duplicate = context()
duplicate.entries.push(duplicate.entries[0])
check(strategy249(duplicate).every(r => r.amount === null), 'Повторная строка попала в сумму.')

const unlinked = context()
unlinked.entries[1].row.item.sku = '001'
Object.assign(unlinked.shops[1], { center227: { links: [] } })
const partial = strategy249(unlinked)
check(!partial.some(r => r.title.startsWith('Один товар')), 'Общий SKU не подтверждает связь.')
check(find(partial, 'Связи').status === 'hold', 'Нужна явная связь.')
const stale = context()
stale.entries[0].row.item.assortment!.asOf = '2026-02-27'
stale.snapshot!.net = null
const held = strategy249(stale)
check(find(held, 'Размещение').status === 'hold' && find(held, 'Общий бюджет').amount === null,
  'Разные дни снимков не дают общего плана.')
check(find(held, 'Цель').amount === null, 'Неизвестная прибыль не равна нулю.')
const deficit = context()
deficit.snapshot!.gap = 1
check(find(strategy249(deficit), 'Общий бюджет').status === 'hold', 'Сначала закройте кассовый разрыв.')

const repeatedShop = context()
repeatedShop.shops.push({ ...repeatedShop.shops[0] })
check(strategy249(repeatedShop).every(i => i.status === 'hold'), 'Дубль магазина попал в расчёт.')
const foreign = context()
foreign.entries[0].shop = { ...foreign.shops[0], costScope: 'другой кабинет' }
check(strategy249(foreign).every(i => i.status === 'hold'), 'Смешаны разные источники затрат.')

const competing = context()
competing.entries[0].row.item.assortment!.stock = 1
check(find(strategy249(competing), 'Общий бюджет').amount === 200n,
  'Два дефицита не дают права потратить свободные деньги дважды.')
competing.snapshot!.safe = 5000
for (const e of competing.entries) e.row.item.assortment!.limit = 3
check(find(strategy249(competing), 'Общий бюджет').amount === 300n,
  'Лимит одного артикула общий для обеих площадок.')
competing.entries[1].row.item.assortment!.supplierSku = 'другой артикул'
check(find(strategy249(competing), 'Общий бюджет').status === 'hold',
  'Разные артикулы одной позиции не доказывают независимость лимитов.')

const overlap = context()
overlap.entries[0].row.item.assortment!.peer = 'другая карточка'
const blocked = strategy249(overlap)
check(!find(blocked, 'Размещение').action.includes('Проверьте перенос') &&
  find(blocked, 'Общий бюджет').status === 'hold', 'Нельзя распределять пересекающийся спрос.')
const oldStock = context()
for (const e of oldStock.entries) e.row.item.assortment!.asOf = '2026-01-31'
const outdated = strategy249(oldStock)
check(find(outdated, 'Общий бюджет').status === 'hold' && find(outdated, 'Размещение').status === 'hold',
  'Снимки старше отчёта.')
