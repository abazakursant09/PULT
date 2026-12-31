import { match } from './match228'
import type { Input } from './types228'

function sample(): Input {
  return {
    budget: 50000,
    terms: { A: { enabled: true, minimum: 0, freight: 300, free: null } },
    rates: [{ supplier: 'A', article: 'Ab-01', unit: 'шт', price: 500, minimum: 1, ref: 'Прайс 1' }],
    needs: [{
      product: 'Чай', unit: 'шт', qty: 5,
      parts: [
        { market: 'ozon', store: '01', sku: '001', qty: 3, net: 900, target: 150 },
        { market: 'ozon', store: '02', sku: '001', qty: 2, net: 800, target: 0 },
      ],
      offers: [{ supplier: 'A', article: 'Ab-01', qty: 5, defects: 0, available: 10, packing: 0, confirmed: true }],
    }],
  }
}

function rejects(change: (input: Input) => void): void {
  const input = sample()
  change(input)
  try {
    match(input)
  } catch (error) {
    if (error instanceof Error && /[А-Яа-яЁё]/.test(error.message)) return
    throw error
  }
  throw new Error('Ожидался отказ при некорректных данных.')
}

const valid = sample()
valid.rates.push({ ...valid.rates[0], minimum: 5, price: 450 })
const before = JSON.stringify(valid)
match(valid)
if (JSON.stringify(valid) !== before) throw new Error('Изменены входные данные.')

const disabled = sample()
disabled.terms.B = { ...disabled.terms.A, enabled: false }
disabled.needs[0].offers.push({ ...disabled.needs[0].offers[0], supplier: 'B', confirmed: false })
match(disabled)

rejects(x => { x.needs[0].offers[0].confirmed = false })
rejects(x => { x.needs[0].offers[0].article = 'ab-01' })
rejects(x => { x.needs[0].unit = 'кг' })
rejects(x => {
  x.terms.B = x.terms.A
  x.needs[0].offers[0].supplier = 'B'
})
rejects(x => { x.rates.push({ ...x.rates[0], price: 501 }) })
rejects(x => { x.needs[0].offers.push({ ...x.needs[0].offers[0] }) })
rejects(x => { x.needs.push({ ...x.needs[0] }) })
rejects(x => {
  const need = x.needs[0]
  x.needs.push({ ...need, product: 'Кофе', parts: need.parts.map(p => ({ ...p, sku: '002' })) })
})
rejects(x => { x.needs[0].parts[1].store = '01' })
rejects(x => { x.needs[0].qty++ })
rejects(x => { x.needs[0].parts[0].net = NaN })
rejects(x => { x.needs[0].parts[0].target = -1 })
rejects(x => { x.needs[0].parts[0].target = 901 })
rejects(x => { x.needs[0].offers[0].defects = 6 })
rejects(x => { x.rates[0].price = 1.5 })
