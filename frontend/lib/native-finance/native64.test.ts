import { native64 } from './native64'
import type { PulseLine, PulseShop } from './types'

function line(key: string, after: number, basis: PulseLine['basis'] = []): PulseLine {
  return { key, title: key, before: 750, after, basis, times: 1, ref: 'Строка 12', points: [] }
}
function shop(market: string, ...lines: PulseLine[]): PulseShop {
  return { id: market, label: 'Тест', market, lines, revision: 'v', count: 2, suggestions: {},
    periods: ['2026-02-01/2026-02-28', '2026-03-01/2026-03-31'] }
}
function run(...shops: PulseShop[]) {
  return native64({ shops, entries: [], snapshot: null, goal: null })
}
const delivery = line('delivery', 1250)
const ad = line('ads:a', 500, ['sku', '001'])
const net = line('ads:net', 900, ['matched', 28])
for (const market of ['wildberries', 'ozon', 'yandex']) {
  const rows = run(shop(market, ad, net, delivery))
  const [d, a] = rows
  if (rows.length !== 2 || d.title !== 'Доставка' || d.amount !== 1250n ||
      !d.detail.includes('2026-03-31') || a.amount !== 900n || !a.detail.includes('2026-03-28') ||
      rows.some(r => r.status !== 'fact' || r.store !== market || !r.detail.includes('Строка 12'))) {
    throw Error('Нужны текущие суммы, охваченные даты и ссылки без повторного счёта.')
  }
}
const details = run(shop('wildberries', ad, line('ads:b', 0), delivery))
if (details.length !== 3 || details[1].sku !== '001' || details[1].amount !== 500n ||
    details[2].amount !== 0n || details[2].status !== 'fact') throw Error('Отдельные статьи и явный ноль')
for (const ads of [[], [ad, net, net], [{ ...net, ref: '' }], [line('ads:net', 100, ['matched', 29])],
  [{ ...ad, after: -1 }], [{ ...net, points: [{ period: '2026-03-01/2026-03-31', before: 750, after: 899 }] }]]) {
  const rows = run(shop('ozon', delivery, ...ads))
  if (rows.length !== 2 || rows[0].amount !== 1250n || rows[1].amount !== null ||
      rows[1].status !== 'hold') throw Error('Отсутствие или конфликт рекламы не отменяет доставку.')
}
if (run(shop('yandex', delivery, delivery, net))[0].amount !== null) throw Error('Повтор доставки.')
