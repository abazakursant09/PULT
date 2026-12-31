import { promotion243 } from './promotion243'
import type { Entry, Insight } from './types250'
import type { ProfitPeriod, PulseShop } from './types'

function check(ok: boolean, message: string): void {
  if (!ok) throw new Error(message)
}

const periods = ['2024-01-01/2024-01-07', '2024-01-08/2024-01-14', '2024-01-15/2024-01-21']
const shop: PulseShop = { id: '1', market: 'ozon', label: 'Тест', periods: periods.slice(1),
  count: 2, revision: '1', lines: [], suggestions: {} }
function sample(loss: boolean): Entry {
  const sku = loss ? '01' : '02'
  const quantities = loss ? [20, 20, 10] : [18, 19, 20]
  const pair = (qty: number): ProfitPeriod => ({
    qty, sales: qty * 200, fee: 0, delivery: 0, other: 0, refunds: 0, previous: 0, current: 0,
    ads: loss ? 1200 : 200,
  })
  const points = quantities.map((qty, i) => ({
    ...pair(qty), period: periods[i], cost: 100n, contribution: BigInt(qty * 100 - pair(qty).ads),
  }))
  return { shop, points, outcomes: [], row: {
    ready: true, cost: 100n, before: points[1].contribution, after: points[2].contribution,
    item: { sku, unit: 'шт', net: false, pair: [points[1], points[2]],
      trial: { demand: 10, raw: 10, shift: 0, spread: 0, runs: 2, baselineError: 0, correctedError: 0,
        base: 200, test: 200, control: 10, treated: 10, stock: 50, forward: 0, reverse: 0,
        fixed: 0, baseRate: 0, rates: [0, 0, 0],
        ads: { control: 5, exposed: loss ? 6 : 10, attributed: 5, spend: loss ? 300 : 200, extraCosts: 0 } },
      assortment: { asOf: '2024-01-21', stock: 10, reserved: 2, incoming: 2, demand: 25,
        limit: 14, minimum: 5, pack: 4, fixed: 10, netUnit: 180, supplierSku: sku, series: [],
        peer: loss ? '02' : undefined, revenue: points[2].sales },
    },
  } }
}

function run(...entries: Entry[]) {
  return promotion243({ shops: [shop], entries, goal: null, snapshot: null })
}
const weak = sample(true), strong = sample(false)
weak.outcomes = [{ period: periods[1], kind: 'ads', expected: 500n, actual: -75n },
  { period: periods[2], kind: 'price', expected: 300n, actual: 250n }]
const results = run(weak, strong)
function find(group: string, sku: string, prefix: string): Insight {
  const matches = results.filter(r => r.group === group && r.sku === sku && r.title.startsWith(prefix))
  if (matches.length !== 1) throw new Error('Ожидался один вывод: ' + prefix)
  return matches[0]
}
const ad = (prefix: string) => find('Реклама', '01', prefix)
const matrix = (sku: string, prefix: string) => find('Ассортимент', sku, prefix)
check(ad('Реклама на единицу').detail.includes('1,20'), 'Расход на единицу')
check(ad('Атрибуция').detail.includes('разницы: 4'), 'Не все приписанные продажи дополнительные')
check(ad('Предел рекламных').amount === 1000n, 'Добавить расходы обратно ровно один раз')
check(ad('Рекламный тест').amount === -200n, 'Убыток теста')
check(ad('Проверить перенос').amount === 200n, 'Ограничение переноса')
check(ad('Итог прошлой').amount === -75n, 'Сохранить знак фактического изменения')
check(matrix('02', 'Класс вклада ABC: A').status === 'fact', 'ABC положительного вклада')
check(matrix('01', 'Класс вклада ABC: —').status === 'fact', 'Убытки не входят в ABC')
check(matrix('02', 'Стабильность продаж XYZ: X').status === 'fact', 'XYZ по истории продаж')
check(matrix('01', 'Возможное замещение').status === 'check', 'Замещение только гипотеза')
check(matrix('01', 'Продажи скрывают').amount === -200n, 'Скрытый убыток')
check(matrix('02', 'Предел пополнения: 12').status === 'model', 'Лимит и упаковка')
check(matrix('01', 'Что изменится').amount === 200n, 'Сценарий вывода')
check(matrix('02', 'Защитить наличие').status === 'check', 'Стратегия AX')

const partial = sample(true)
partial.points = partial.points.slice(1)
partial.row.item.trial = null
const incomplete = run(partial)
check(incomplete.some(i => i.title.startsWith('XYZ') && i.status === 'hold'), 'Короткая история')
check(incomplete.some(i => i.title.startsWith('Нет разделения') && i.status === 'hold'), 'Нет атрибуции')
check(!incomplete.some(i => i.title.includes('тест ниже')), 'Убыток SKU не доказывает убыток кампании')
check(run(weak, weak).every(i => i.status === 'hold'), 'Дубли SKU')
check(!run(weak, { ...strong, shop: { ...shop, id: '2' } }).some(i =>
  i.title.includes('перенос') || i.title.includes('замещение')), 'Не смешивать магазины')
check(run().length === 0, 'Нет данных')

const net = { key: 'ads:net', before: 1000, after: 1700, title: 'Реклама', times: 1,
  basis: ['matched', 7], ref: 'Строки 3–5', points: [] }
function reconcile(lines: PulseShop['lines']) {
  const saved = { ...shop, lines, profitBasis: [weak.row.item, strong.row.item] }
  return promotion243({ entries: [], shops: [saved, saved], snapshot: null, goal: null })
}
const allocation = reconcile([net])
check(allocation.length === 1 && allocation[0].amount === 300n, 'Остаток без привязки, не повтор расхода')
check(reconcile([{ ...net, after: 1400 }])[0].status === 'fact', 'Расходы сходятся')
check(reconcile([{ ...net, after: 1200 }])[0].amount === -200n, 'Превышение не обнулять')
check(!reconcile([{ ...net, basis: ['matched', 6] }]).length, 'Не сравнивать неполный период')
check(!reconcile([net, { ...net, key: 'ads:detail' }]).length, 'Не складывать итог и разбивку')
check(ad('Атрибуция').detail.includes('группе показа: 1'), 'Продажа без атрибуции')
const overlap = ad('Проверить каннибализацию')
check(overlap.status === 'check' && overlap.detail.includes('0,60') && overlap.detail.includes('3,00'),
  'Стоимость приписанной продажи и дополнительной единицы')
check(ad('Рекламный тест').detail.includes('от 3 ед.'), 'Порог окупаемости')
check(ad('Проверить перенос').status === 'check', 'Связанные товары требуют общего контроля')
const uncertain = sample(false)
uncertain.row.item.trial!.ads!.attributed = 6
check(!run(weak, uncertain).some(i => i.title.includes('перенос')), 'Не расширять при расхождении атрибуции')
const noLift = sample(true)
noLift.row.item.trial!.ads!.control = 6
check(run(noLift).some(i => i.detail.includes('положительного прироста нет')), 'Нет деления на нулевой прирост')
