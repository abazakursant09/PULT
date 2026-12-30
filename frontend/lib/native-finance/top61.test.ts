import { top61 } from './top61'
import type { PulseLine, PulseShop } from './types'

function line(key: string, before: number, after: number, basis: PulseLine['basis'] = []): PulseLine {
  return { key, before, after, title: key, ref: 'Строка 3', basis, points: [], times: 1 }
}
function shop(id: string, ...lines: PulseLine[]): PulseShop {
  return { id, lines, label: 'Тест', market: 'ozon', count: 2, revision: '1', suggestions: {},
    periods: ['2026-01-01/2026-01-07', '2026-01-08/2026-01-14'] }
}

const a = shop('a', line('ads:net', 100, 135), line('ads:click', 0, 5000), line('delivery', 800, 20))
const b = shop('b', line('ads:b', 10, 40), line('ads:a', 0, 30), line('delivery', 0, 1),
  line('ads:c', 10, 5), line('ads:d', 50, 50), line('fee', 0, 9000))
for (const shops of [[a, b], [b, a]]) {
  const rows = top61(shops)
  if (rows.map(r => r.delta).join() !== '35,30,30,1,-780' || rows[1].key !== 'ads:a' ||
      rows[0].store !== 'a' || rows[0].ref !== 'Строка 3' || rows[4].delta !== -780n) {
    throw Error('Порядок, ограничение, знак или повтор рекламы')
  }
}
const months = { ...shop('m', line('delivery', 280, 330), line('ads:net', 280, 330, ['matched', 28])),
  periods: ['2026-02-01/2026-02-28', '2026-03-01/2026-03-31'] }
const [matched, scaled] = top61([months])
if (matched.before !== 280n || matched.delta !== 50n || !matched.period.includes('28 дн.') ||
    scaled.before !== 310n || scaled.after !== 330n || scaled.delta !== 20n || !scaled.period.includes('31 дн.')) {
  throw Error('Нельзя повторно пересчитывать сопоставленные дни')
}
const duplicate = line('ads:net', 10, 20)
if (top61([a, a, shop('x', duplicate, duplicate, line('ads:part', 1, 8)),
  shop('y', line('delivery', 0, 1), line('delivery', 1, 2)),
  shop('z', line('ads:a', 0, 2, ['matched', 8]), line('delivery', -1, 5)),
  { ...months, periods: [months.periods[0], months.periods[0]] },
  shop('no-ref', { ...duplicate, ref: ' ' }), shop('unsafe', line('delivery', 0, 1.5))]).length) {
  throw Error('Повторы, неподтверждённые суммы или несопоставимые периоды')
}
