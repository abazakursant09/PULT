import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import { price } from './price239'
import { model } from './model240'
import { scenarios } from './scenarios240'
import type { Context, Entry, Insight } from './types250'

function cards({ shop, row }: Entry): Insight[] {
  const { item, ready, cost, before, after } = row
  const scope = { group: 'Разбор', store: shop.id, sku: item.sku }
  const hold = (detail: string, action: string): Insight[] => [{
    ...scope, status: 'hold', title: 'Цена не рассчитана', amount: null, detail, action,
  }]
  if (item.net !== false || item.direct) return hold(
    'Нетто или прямой расчёт не позволяют восстановить долю комиссии.',
    'Сверьте продажи до удержаний и комиссию отдельными строками.')
  if (!ready || typeof cost !== 'bigint' || cost < 0n || typeof before !== 'bigint' ||
      typeof after !== 'bigint' || item.pair?.length !== 2 || shop.partial?.rows.some(r => r.sku === item.sku) ||
      (shop.profitBasis && !shop.profitBasis.includes(item))) {
    return hold('Не подтверждены исходные данные товара.', 'Сверьте SKU, себестоимость и вклад за оба периода.')
  }
  for (const p of item.pair) {
    if (p && (p.refunds || p.previous || p.current)) return hold(
      'Есть возвраты. Их нельзя переоценить по новой цене.', 'Выберите два периода без возвратов.')
    if (!p || p.refunds !== 0 || p.previous !== 0 || p.current !== 0 ||
        ![p.qty, p.sales, p.fee, p.delivery, p.ads, p.other].every(n => Number.isSafeInteger(n) && n >= 0) ||
        !p.qty || !p.sales || p.fee >= p.sales) {
      return hold('Некорректные продажи или расходы.', 'Проверьте количество, суммы в копейках и комиссию ниже выручки.')
    }
  }
  const [old, now] = item.pair
  const qty = BigInt(now.qty), sales = BigInt(now.sales), fee = BigInt(now.fee)
  const expenses = qty * cost + BigInt(now.delivery) + BigInt(now.ads) + BigInt(now.other)
  if (sales - fee - expenses !== after) return hold(
    'Текущий вклад не сходится с продажами за вычетом расходов.', 'Сверьте себестоимость, комиссию, доставку и рекламу.')

  const denominator = qty * (sales - fee)
  const floor = (expenses * sales + denominator - 1n) / denominator
  const contribution = (unit: bigint) => unit * qty - round(unit * qty * fee, sales) - expenses
  const choice = price(row)
  const target = choice?.target ?? (after < 0n ? floor : null)
  const result: Insight[] = [{
    ...scope, title: 'Минимальная цена без убытка', status: 'model', amount: floor,
    detail: `Порог до округления комиссии: ${rub(floor)}/ед. Вклад при ${qty} ед.: ${rub(contribution(floor))}. Сейчас в среднем ${rub(round(sales, qty))}/ед.`,
    action: after < 0n ? 'Проверьте скидки и цену после акций: текущий вклад отрицательный.'
      : 'Сравнивайте с порогом цену после скидки продавца.',
  }]
  if (target === null) {
    result.push({ ...scope, title: 'Прежний вклад на единицу сохранён', status: 'fact', amount: null,
      detail: `Было ${rub(round(before, BigInt(old.qty)))}, сейчас ${rub(round(after, qty))} на единицу.`,
      action: 'Повышение для восстановления вклада не требуется.' })
    return result
  }
  const base = contribution(target)
  const lower = contribution(target - 1n)
  const goal = before > 0n ? before : 0n
  const reached = lower * BigInt(old.qty) >= goal * qty
  result.push({
    ...scope, title: goal ? 'Цена для восстановления прежнего вклада' : 'Цена для выхода в ноль',
    status: 'model', amount: target,
    detail: `${rub(target)}/ед. при ${qty} продажах. Цель на единицу: ${rub(round(goal, BigInt(old.qty)))}. Вклад за период: ${rub(base)}, изменение ${rub(base - after, true)}.`,
    action: 'Проверьте цену при прежней доле комиссии и неизменных расходах. Объём продаж не гарантирован.',
  }, {
    ...scope, title: 'Цена на копейку ниже', status: 'model', amount: lower - base,
    detail: `При ${rub(target - 1n)}/ед. вклад ${rub(lower)} вместо ${rub(base)}. Комиссия округлена на весь объём.`,
    action: reached ? 'Цель достигается только с учётом округления. Сверьте порядок начисления комиссии.'
      : 'Не округляйте цену вниз: вклад окажется ниже цели.',
  })
  const m = model(row, { kind: 'price', target, gain: base - after, title: '', detail: '' })
  const scenario = m && scenarios(m)
  if (scenario) {
    const low = after + scenario.low
    result.push({ ...scope, title: 'Риск потери одной продажи', status: 'model', amount: low - base,
      detail: `При ${qty - 1n} вместо ${qty} ед. вклад ${rub(low)} вместо ${rub(base)}. Доставка меняется с объёмом, реклама и прочие расходы фиксированы.`,
      action: low < after ? 'Даже одна потерянная продажа ухудшит текущий результат. Ограничьте тест.'
        : 'Сверьте фактический объём после теста. Это сценарий, не прогноз спроса.' })
  }
  return result
}

export function price301(ctx: Context): Insight[] {
  return ctx.entries.flatMap(cards)
}
