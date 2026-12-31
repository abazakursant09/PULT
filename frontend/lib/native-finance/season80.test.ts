import { factor80, season80 } from './season80'
import type { Month80, Run80 } from './business80'

const months: Month80[] = Array.from({ length: 24 }, (_, i) => {
  const month = new Date(Date.UTC(2023, i, 1)).toISOString().slice(0, 7)
  const days = new Date(Date.UTC(2023, i + 1, 0)).getUTCDate()
  const rate = i < 12 ? 2 : 5
  return { month, days, sales: (days - 5) * rate + 90, out: 2, promoDays: 3, promo: 90,
    stock: 0, fees: 0, returns: 0, refs: ['Отчёт ' + month] }
})
if (factor80(months) !== 100) throw Error('Промо, отсутствие товара и рост между годами не сезонность')
const peak = months.map((m, i) => i === 0 ? { ...m, sales: m.sales + 52 } : m)
// First January: 2 × 305 / (305 + 26); second January: 1.
if (factor80(peak) !== 142) throw Error('Равный вес годов, округление в конце')
const zero = months.map((m, i) => i % 12 ? m : { ...m, sales: m.promo })
if (factor80(zero) !== 0) throw Error('Нулевая скорость продаж известна')
for (const invalid of [months.slice(1), [...months.slice(0, 23), months[22]],
  months.map((m, i) => i === 13 ? { ...m, days: 28 } : m),
  months.map(m => ({ ...m, sales: m.promo }))]) {
  if (factor80(invalid) !== null) throw Error('Нет сопоставимой базы')
}
for (const change of [{ out: 28 }, { sales: 89 }, { promoDays: 0 }, { out: -1 }, { promo: 0.5 },
  { month: '2023-1' }, { month: '2022-12' }]) {
  if (factor80([{ ...months[0], ...change }, ...months.slice(1)]) !== null) throw Error('Некорректный месяц')
}
const line = { market: 'Озон', store: 'магазин', sku: '001', barcode: '123', pack: 1, months, refs: ['Карточка'] }
const run: Run80 = { lines: [line, { ...line, sku: '002', months: [] }], budget: 0, available: 0,
  actions: [], facts: [], selected: [] }
const [model, hold] = season80(run)
if (model.status !== 'model' || model.store !== line.store || model.sku !== '001' || model.amount !== null ||
    !model.title.includes('2025-01') || !model.title.includes('100%') ||
    !model.detail.includes(' Источник: Карточка; Отчёт 2023-01') || hold.status !== 'hold')
  throw Error('Следующий месяц, источники и независимая проверка SKU')
