import { daily70 } from './daily70'
import type { Insight } from './types250'

const sections = Array.from({ length: 42 }, () => ({ name: '', rows: [] as Insight[] }))
const cash: Insight = { title: 'Риск кассового разрыва', status: 'check', amount: -1n,
  detail: 'Без резерва', action: 'Отложите закупку.' }
const gap: Insight = { store: 'А', sku: '01', title: 'Недобор · 01', status: 'check', amount: -20n,
  detail: 'Файл 1, строки 4–6. Партия не подтверждена.', action: 'Сверьте номер партии.' }
const loss: Insight = { ...gap, status: 'fact', title: 'Отрицательный вклад', amount: -900n }
const drop: Insight = { ...loss, sku: '02', title: 'Падение', amount: -10000n }
sections[28].rows = [{ ...cash, title: 'Платежи затронут резерв', amount: -400n }, cash, cash]
sections[33].rows = [gap, { ...gap }, { ...gap, amount: 900n, sku: '03' }]
sections[37].rows = [loss, { ...loss, store: 'Б' }, { ...loss, store: 'В', amount: -100n }]
sections[38].rows = [drop]
const result = daily70(sections)
if (result.length !== 3 || result[0].amount !== -1n || result[1].amount !== -20n ||
    result[2].store !== 'Б' || result[2].amount !== -900n) throw Error('Приоритет и изоляция одинаковых SKU.')
if (result[1].title !== gap.title || result[1].detail !== gap.detail || !result[1].action.startsWith(gap.action) ||
    result.some(r => !r.action.includes('Проверка:')) || gap.action !== 'Сверьте номер партии.')
  throw Error('Сохраните строки, подсказку и исходный объект.')
sections[28].rows = []
sections[33].rows = []
sections[37].rows = [loss, { ...loss, sku: '03', status: 'hold' }]
for (const i of [39, 40, 41]) {
  sections[i].rows = [{ ...loss, sku: String(i), status: 'model', amount: 100000n }]
  const rows = daily70(sections)
  if (rows.length !== 3 || rows[0].amount !== loss.amount || rows[1].amount !== drop.amount ||
      rows[2].sku !== String(i) || rows[2].status !== 'model') throw Error('Расчёт не выше факта.')
  sections[i].rows = []
}
if (daily70([]).length || daily70([{ name: '33. Сверка', rows: [gap, gap] }]).length !== 1)
  throw Error('Пустой план и повтор недобора.')
