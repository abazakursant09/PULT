import { formatDriverMoney } from './money'
import { select } from './select239'
import type { Choice } from './types239'

const titles = {
  freight: 'Сверить тариф доставки',
  ads: 'Проверить расходы на рекламу',
  price: 'Проверить цену товара',
  returns: 'Сверить причины возвратов',
}

function choice(kind: Choice['kind'], gain: bigint | null): Choice {
  const target = 12345n
  return { kind, title: titles[kind], detail: 'Сравните с ориентиром ' + formatDriverMoney(target), gain, target }
}

const freight = choice('freight', 500n)
const ads = choice('ads', 500n)
const price = choice('price', 500n)
const exposure = choice('returns', 500n)
const input = [exposure, price, ads, freight, { ...freight }]
const result = select(input)
if (result.ordered.map(c => c.kind).join() !== 'freight,ads,price,returns' ||
    result.best?.kind !== 'freight' || result.best.gain !== 500n) {
  throw new Error('Нарушен приоритет при равных суммах или повтор учтён дважды.')
}
if (input[0] !== exposure || input.length !== 5 || freight.gain !== 500n) {
  throw new Error('Исходные варианты не должны меняться.')
}

const large = 2n ** 60n
const ranked = select([choice('freight', large), choice('returns', large + 2n), choice('price', large + 1n)])
if (ranked.ordered[0].kind !== 'returns' || ranked.best?.kind !== 'price') {
  throw new Error('Сравнивайте копейки точно и не выдавайте возвраты за экономию.')
}

for (const patch of [{ gain: 501n }, { target: null }, { title: 'Уточнить тариф' }, { detail: 'Другой расчёт' }]) {
  const conflict = { ...freight, ...patch }
  for (const rows of [[freight, conflict, freight, ads], [conflict, freight, ads, conflict]]) {
    const selected = select(rows)
    if (selected.ordered.length !== 1 || selected.best?.kind !== 'ads') {
      throw new Error('Противоречивые варианты одного вида нужно исключать целиком.')
    }
  }
}

const threshold = choice('ads', null)
const review = select([threshold, exposure, { ...threshold }])
if (review.best !== null || review.ordered.length !== 2 || review.ordered[1].target !== threshold.target) {
  throw new Error('Сохраните порог без оценки выгоды и не выбирайте его лучшим.')
}
if (select([]).best !== null || select([choice('price', 0n), choice('ads', -1n)]).best !== null) {
  throw new Error('Без положительного эффекта нет лучшего действия.')
}
