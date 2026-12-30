import { merge336 } from './merge336'
import type { PulseLine, PulseShop } from './types'

const periods = ['2026-01-01/2026-01-07', '2026-01-08/2026-01-14']
function line(key: string, before: number, after: number): PulseLine {
  return { key, title: key, before, after, ref: 'Лист ' + key, basis: ['matched', 7], times: 2,
    points: [{ period: periods[1], before, after }, { period: periods[0], before: 0, after: before }] }
}
function shop(lines: PulseLine[], id = '1'): PulseShop {
  return { id, label: 'Тест', market: 'ozon', revision: '1', periods, count: 2, lines, suggestions: {} }
}
function run(...shops: PulseShop[]) {
  return merge336({ shops, entries: [], snapshot: null, goal: null })
}
const net = line('ads:net', 100, 200)
const a = line('ads:click', 30, 80), b = line('ads:order', 70, 120)
const clean = shop([net, a, b, line('delivery', 80, 120)])
const original = JSON.stringify(clean)
if (run(clean, shop([net], '2'), shop([a, b], '3')).length) throw Error('Ложное предупреждение')
if (JSON.stringify(clean) !== original) throw Error('Изменены источники')
const mismatch = run(clean, shop([line('ads:net', 100, 201), a, b], '2'))
if (mismatch.length !== 1 || mismatch[0].store !== '2' || mismatch[0].amount !== 1n ||
    !mismatch[0].detail.includes(periods[1]) || !mismatch[0].detail.includes(a.ref)) {
  throw Error('Не найдено расхождение на копейку')
}
const earlier = run(shop([line('ads:net', 90, 200), a, b]))
if (earlier.length !== 1 || earlier[0].amount !== 10n || !earlier[0].detail.includes(periods[0])) {
  throw Error('Не проверен первый период')
}
const overlap = run({ ...clean, periods: [periods[0], '2026-01-07/2026-01-13'] })
if (!overlap.some(x => x.title.includes('пересекаются'))) throw Error('Общий день')
const duplicate = run(shop([net, a, b, { ...b, ref: 'Второй файл' }]))
if (duplicate.length !== 1 || !duplicate[0].title.includes('Повтор') || duplicate[0].amount !== null) {
  throw Error('Повтор не должен увеличивать итог')
}
const copy = { ...a, points: [...a.points, a.points[1]] }
if (!run(shop([copy])).some(x => x.title.includes('Повтор'))) throw Error('Повтор периода в истории')
const broken = { ...a, points: [a.points[0], { ...a.points[1], after: 31 }] }
const blocked = run(shop([net, broken, b]))
if (blocked.length !== 1 || blocked[0].status !== 'hold' || blocked[0].amount !== null) {
  throw Error('Несогласованная цепочка не пригодна для сложения')
}
const missing = run(shop([{ ...net, ref: '  ' }, a, b]))
if (missing.length !== 1 || !missing[0].detail.includes(net.key) || !missing[0].action) {
  throw Error('Нет ссылки на источник')
}
