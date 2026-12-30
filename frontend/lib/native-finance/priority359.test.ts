import { priority359 } from './priority359'
import type { Insight } from './types250'

const sections = Array.from({ length: 150 }, () => ({ name: '', rows: [] as Insight[] }))
const summary: Insight = { store: 'А', status: 'fact', amount: 300n, title: 'Вклад',
  detail: 'Июль. Источник: Лист 1', action: 'Сверьте вклад.' }
const fact = { ...summary, sku: '01', title: 'После решения', amount: 0n,
  action: 'Сильнее повлиял объём. Сверьте продажи.' }
const model: Insight = { ...fact, status: 'model', amount: 900n, title: 'Логистика' }
const hold: Insight = { ...summary, status: 'hold', amount: null, title: 'Нет данных' }
const pick = () => priority359(sections, 'А')
if (pick() !== null) throw Error('Пустой набор')
sections[131].rows = [summary]
sections[143].rows = [{ ...summary, store: 'Б', status: 'hold' }, summary]
sections[139].rows = [{ ...fact, store: 'Б' }, fact]
sections[142].rows = [model]
const result = pick()
if (result?.index !== 139 || result.row.amount !== 0n || result.row.store !== 'А' ||
    !result.row.title.startsWith('Динамика после отметки') || result.row.action.includes('повлиял') ||
    result.row.detail !== fact.detail || fact.title !== 'После решения') throw Error('Факт, ноль и исходные данные')
for (const status of ['hold','check'] as const) {
  sections[143].rows = [{ ...hold, status }]
  if (pick()?.index !== 143) throw Error('Сначала прибыль')
  sections[131].rows = [{ ...hold, status }]
  if (pick()?.index !== 131) throw Error('Сначала данные по товарам')
  sections[131].rows = [summary]
}
sections[143].rows = [{ ...hold, action: 'Укажите налог, постоянные и прочие расходы магазина за период.' }]
if (pick()?.index !== 143 || pick()?.row.status !== 'check' || pick()?.row.amount !== null)
  throw Error('Общие расходы не отменяют подтверждённый вклад')
sections[143].rows = [summary]
sections[139].rows = [{ ...fact, status: 'check' }, { ...fact, sku: undefined }]
if (pick()?.index !== 142) throw Error('Модель только без подтверждённой динамики')
sections[139].rows = [fact, { ...fact, amount: 1n }]
sections[142].rows = [{ ...model, action: '' }, { ...model, sku: '02', amount: 0n }]
const fallback = { ...fact, route208: 89 }
sections[136].rows = [fallback]
sections[89].rows = [{ ...fact, sku: '1' }, { ...fact, store: 'Б' }]
if (pick()?.index !== 136) throw Error('Не открывать чужой SKU')
sections[89].rows.push(fact)
if (pick()?.index !== 89) throw Error('Точный переход')
sections[136].rows = []
const guide = { ...hold, sku: '01', destination: 89 }
sections[145].rows = [guide]
if (pick()?.index !== 89 || pick()?.row !== guide) throw Error('Подсказка с маршрутом')
sections[89].rows.push(fact)
if (pick()?.index !== 145) throw Error('Неоднозначный переход')
if (priority359(sections, 'В') !== null) throw Error('Изоляция магазина')
