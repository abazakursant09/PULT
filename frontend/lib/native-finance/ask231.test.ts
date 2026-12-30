import { ask } from './ask231'
import type { Input } from './types228'

function sample(): Input {
  const rate = { supplier: 'А', article: '001', unit: 'шт', ref: 'Тест' }
  return {
    budget: 610,
    terms: { А: { enabled: true, minimum: 0, freight: 60, free: 600 } },
    rates: [
      { ...rate, minimum: 9, price: 50 },
      { ...rate, minimum: 6, price: 110 },
      { ...rate, minimum: 1, price: 130 },
    ],
    needs: [{
      product: 'Товар', unit: 'шт', qty: 3,
      parts: [{ market: 'Тест', store: 'М', sku: '1', qty: 3, net: 300, target: 50 }],
      offers: [{ supplier: 'А', article: '001', qty: 3, defects: 1, available: 5,
        packing: 5, confirmed: true }],
    }],
  }
}

function expect(input: Input, price: number | null, saving: number): void {
  const caps = ask(input)
  if (caps.length !== 1 || caps[0].ask !== price || caps[0].saving !== saving || !caps[0].reason) {
    throw new Error('Ошибка расчёта цены: ' + JSON.stringify(caps))
  }
}

const input = sample()
if (ask(input)[0].price !== 110) throw new Error('Неверный порог цены для шести единиц')
expect(input, 100, 60)
input.budget = 609
expect(input, 89, 66) // 660 - (534 + 60)
input.terms.А.minimum = 535
expect(input, null, 0)
input.terms.А.minimum = 534
expect(input, 89, 66)
input.terms.А.free = null
expect(input, 89, 126)
input.budget = 800
expect(input, 110, 0)
input.terms.А.minimum = 0
input.needs[0].parts[0].target = 100
expect(input, 88, 132) // Only three units earn revenue, not four usable units.

const stock = sample()
stock.needs[0].offers[0].available = 1
expect(stock, null, 0)
stock.needs[0].offers[0].available = 5
stock.rates = stock.rates.slice(0, 1)
expect(stock, null, 0)
stock.needs[0].offers[0].confirmed = false
if (ask(stock).length) throw new Error('Неподтверждённое предложение')
stock.needs[0].offers[0].confirmed = true
stock.terms.А.enabled = false
if (ask(stock).length) throw new Error('Отключённый поставщик')

const large = sample()
large.rates[1].price = 1_000_000_000_000
expect(large, 100, 5_999_999_999_400)
large.budget = 1.5
let rejected = false
try { ask(large) } catch (error) {
  rejected = error instanceof Error && /[а-я]/i.test(error.message)
}
if (!rejected) throw new Error('Дробные копейки не отклонены')
