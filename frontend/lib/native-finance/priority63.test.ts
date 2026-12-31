import { priority63 } from './priority63'
import type { Insight } from './types250'

function line(sku: string, amount: bigint | null, status: Insight['status'] = 'model'): Insight {
  return { store: 'А', sku, amount, status, title: 'Вклад', detail: 'Синтетика', action: 'Сверьте расходы.' }
}

const loss = Object.freeze(line('01', -5198n, 'fact'))
const model = line('01', 500n)
const second = { ...model, store: 'Б' }
const hold = line('02', null, 'hold')
const check = line('03', null, 'check')
const rows = [model, second, hold, loss, check, { ...loss }]
Object.freeze(rows)
const result = priority63(rows)
if (result.length !== 4 || [loss, check, second, hold].some((row, i) => result[i] !== row)) {
  throw Error('Убыток 51,98 ₽ выше сценария 5 ₽. Нужны исходные ссылки без повторов магазина и SKU.')
}
const big = line('04', 9007199254740992n)
const bigger = { ...big, amount: 9007199254740993n }
if (priority63([big, bigger])[0] !== bigger) throw Error('Не терять копейки при сравнении.')
const urgent = { ...check, due: '2026-02-28' }
const later = { ...check, due: '2026-03-01' }
const risk = { ...check, risk: true }
const invalid = { ...check, due: '2026-02-30' }
if (priority63([later, invalid, urgent])[0] !== urgent || priority63([check, risk])[0] !== risk) {
  throw Error('Учитывать только явный риск и корректную дату.')
}
const likely = { ...model, probability: 0.8 }
const unlikely = { ...model, probability: 0.2 }
const words = { ...model, detail: 'Срочно, вероятность 99%, до 2026-01-01' }
if (priority63([unlikely, likely])[0] !== likely || priority63([model, words])[0] !== model ||
    priority63([words, model])[0] !== words) throw Error('Не угадывать вероятность или срок по тексту.')
const noSku = { ...hold, sku: undefined }
if (priority63([noSku, { ...noSku }, { ...noSku, detail: 'Нет отчёта' }]).length !== 2) {
  throw Error('Разные проверки без SKU нельзя склеивать.')
}
if (priority63([line('03', 2n, 'fact'), line('04', 0n), line('05', null), line('', 500n),
  { ...check, title: 'Черновик запроса' }, { ...check, action: ' ' }]).length) {
  throw Error('Не включать черновики, положительные факты и неподтверждённые модели.')
}
