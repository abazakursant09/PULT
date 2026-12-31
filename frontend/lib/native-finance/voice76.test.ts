import type { Quality76 } from './quality76'
import { voice76 } from './voice76'

const row: Quality76 = {
  sku: '001', period: '2026-05-01/2026-05-31', key: 'a', reason: 'Не подошёл размер',
  review: ' НЕ  подошёл\tразмер ', lot: 'L1', supplier: 'Тест', sold: 10,
  reverse: 1101, damage: 200, markdown: 30, reimbursed: 100, refund: 99000, compensation: 80000,
  refs: ['Акт 1'], missing: [], liable: false, options: [],
}
const second = { ...row, key: 'b', review: 'не подошёл размер', reverse: 1202, refs: ['Акт 2'] }
const older = { ...row, period: '2026-04-01/2026-04-30', key: 'old', refs: ['Старый акт'] }
const cards = voice76([row, second, older, { ...row, sku: '002', key: 'c' }], 'shop')
const first = cards[0]
if (cards.length !== 2 || first.sku !== '001' || first.store !== 'shop' || first.amount !== 2563n ||
    !first.title.includes('Повторное совпадение') || !first.detail.includes('25,63 ₽') ||
    !first.detail.endsWith(' Источник: Акт 1; Акт 2') || !first.detail.includes('не доказывает') ||
    !first.action.includes('партии') || cards[1].amount !== 1231n) throw Error('Повтор и точные потери')

const [mixed] = voice76([row, { ...second, reason: 'Не подошёл размер обуви' }], 'shop')
if (mixed.amount !== 1231n || !mixed.title.includes('Повтор темы')) throw Error('Подстрока не совпадение')
const cross = voice76([{ ...row, review: 'Брак' }, { ...second, reason: 'Брак' }], 'shop')
if (cross.length !== 2 || cross.some(r => r.amount !== null)) throw Error('Нельзя склеивать разные возвраты')
for (const patch of [{ reason: null }, { review: null }, { review: '  ' }, { reverse: null }]) {
  if (voice76([{ ...row, ...patch }], 'shop')[0].amount !== null) throw Error('Неизвестное не ноль')
}
const large = Number.MAX_SAFE_INTEGER
if (voice76([{ ...row, damage: large, reimbursed: large }], 'shop')[0].amount !== 1131n)
  throw Error('Точность промежуточных сумм')
if (voice76([], 'shop').length) throw Error('Пустой список')
