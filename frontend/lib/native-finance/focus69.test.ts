import { focus69 } from './focus69'
import type { Insight } from './types250'

const loss: Insight = { store: 'А', sku: '01', title: 'Вклад после себестоимости', status: 'fact',
  amount: -500n, detail: 'После расходов', action: 'Сверьте цену.' }
const drop = { ...loss, title: 'Вклад снизился · 01', amount: -900n }
const gap = { ...loss, title: 'План и факт по SKU · 01', amount: -100n }
const cash: Insight = { title: 'Риск кассового разрыва', status: 'check', amount: -50n,
  detail: 'Не хватает на платежи.', action: 'Отложите закупку.' }
const urgent: Insight = { ...loss, status: 'check', title: 'Срочно: проверить поставку', amount: null }
const result = focus69([
  { name: 'План', rows: [drop, loss, { ...drop, store: 'Б' }, { ...loss, store: 'Б' },
    { ...urgent, store: 'В' }, { ...drop, store: 'В' }, { ...urgent, store: 'Г' }] },
  { name: '33. Сверка', rows: [gap, gap, { ...gap, sku: '02', amount: -201n }] },
  { name: '28 · Бюджет', rows: [{ ...cash, title: 'Платежи затронут резерв', amount: -900n }, cash, cash] },
])
if (result.length !== 5 || result[0].store || result[0].amount !== -50n ||
    result[1].store !== 'А' || result[1].sku !== '02' || result[1].amount !== -201n ||
    result[2].title !== loss.title || result[3].title !== drop.title || result[4].store !== 'Г' ||
    result[4].amount !== null) throw Error('Общий дефицит первым, затем одна задача на магазин без суммирования.')
if (focus69([
  { name: '28', rows: [{ ...cash, amount: 0n }, { ...cash, status: 'model' }] },
  { name: '33', rows: [{ ...gap, amount: 10n }, { ...gap, status: 'hold' }] },
  { name: 'Прочее', rows: [{ ...loss, status: 'check' }, { ...loss, title: 'Доставка' },
    { ...loss, store: '' }, { ...urgent, action: '' }] },
]).length || focus69([]).length) throw Error('Не приравнивайте экономию, неполные данные или расчёт к убытку.')
if (focus69([{ name: 'План', rows: [loss, { ...loss }] }]).length !== 1 || loss.amount !== -500n)
  throw Error('Повтор не меняет сумму.')
