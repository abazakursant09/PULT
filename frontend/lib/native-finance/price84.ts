import type { Econ82 } from './economy82'
import type { Option84 } from './options84'
import type { Insight } from './types250'
import { formatDriverMoney as rub, roundDriverDivision as round } from './money'

function compare(r: Econ82) {
  const { qty, stock, sales, commission, unit, profit } = r
  if (r.reason || !r.refs.some(s => s.trim()) ||
      qty === null || !Number.isSafeInteger(qty) || qty < 10 ||
      stock === null || !Number.isSafeInteger(stock) || stock <= 0 ||
      sales === null || !Number.isSafeInteger(sales) || sales <= 0 ||
      commission === null || !Number.isSafeInteger(commission) || commission < 0 || commission >= sales ||
      unit === null || !Number.isSafeInteger(unit) || unit < 0 ||
      profit === null || !Number.isSafeInteger(profit)) return null

  const n = BigInt(qty), low = n * 9n / 10n
  const gross = BigInt(sales), fee = BigInt(commission), cost = BigInt(unit)
  // Fixed expenses cancel against the actual contribution. Round commission on the period total.
  const change = (revenue: bigint, units: bigint) =>
    revenue - gross - (round(revenue * fee, gross) - fee) + cost * (n - units)
  const variants = [100n, 95n, 105n].map(percent => {
    const price = round(gross * percent, 100n * n)
    const current = percent === 100n
    const effect = current ? 0n : change(price * n, n)
    const stress = change(current ? round(gross * low, n) : price * low, low)
    const label = current ? 'Текущая' : percent < 100n ? '−5%' : '+5%'
    return { label, price, effect, stress, floor: effect < stress ? effect : stress }
  })
  const best = variants.reduce((a, b) => b.floor > a.floor ? b : a)
  const option: Option84 | null = best.floor > 0n ? {
    label: 'Цена ' + best.label + ' · ' + rub(best.price),
    effect: best.effect, stress: best.stress, capital: 0n,
    action: 'Проверьте цену ' + rub(best.price) + ' на части продаж. Сравните выкупы и вклад с текущими.',
  } : null
  return { variants, option, low }
}

export function priceOption84(r: Econ82): Option84 | null {
  return compare(r)?.option ?? null
}

export function price84(rows: Econ82[], store: string): Insight[] {
  const [current, previous] = [...new Set(rows.map(r => r.period))].sort().reverse()
  const groups = new Map<string, Econ82[]>()
  for (const row of rows) {
    if (row.period !== current && row.period !== previous) continue
    const group = groups.get(row.sku)
    if (group) group.push(row)
    else groups.set(row.sku, [row])
  }
  const result: Insight[] = []
  for (const [sku, items] of groups) {
    const now = items.find(r => r.period === current)
    if (!now) continue
    const prior = items.find(r => r.period === previous)
    const scope = { store, sku, group: 'Разбор', amount: null }
    const refs = [...new Set(items.flatMap(r => r.refs).map(s => s.trim()).filter(Boolean))]
    const source = refs.length ? ' Источник: ' + refs.join('; ') : ''
    const hold = (action: string) => result.push({ ...scope, status: 'hold', title: 'Сравнение цен отложено',
      detail: current + ' · Нет надёжной базы для расчёта.' + source, action })
    if (items.length !== (prior ? 2 : 1) || !sku.trim() || !current) {
      hold('Сверьте SKU, период и повторы строк.')
      continue
    }
    if (prior && (prior.barcode !== now.barcode || prior.pack !== now.pack)) {
      hold('Сверьте штрихкод и упаковку: вариант товара изменился.')
      continue
    }
    const model = compare(now)
    if (!model) {
      hold(now.reason || 'Нужны от 10 продаж, товар в наличии на конец периода, выручка, комиссия, себестоимость за штуку и вклад по отчёту.')
      continue
    }
    const { option, variants, low } = model
    const comparisons = variants.map(v => v.label + ' (' + rub(v.price) + '): ' +
      rub(v.effect, true) + ' / ' + rub(v.stress, true)).join('; ')
    result.push({ ...scope, status: 'model',
      title: option ? 'Проверить: ' + option.label : 'Устойчивого прироста от смены цены нет',
      detail: current + ' · Изменение к вкладу ' + rub(BigInt(now.profit!)) + ' при ' + now.qty +
        ' шт. / спаде 10% до ' + low + ' шт.: ' + comparisons +
        '. Доля комиссии прежняя, себестоимость зависит от количества, остальные расходы фиксированы. Это не прогноз спроса.' + source,
      action: option?.action ?? 'Сохраните цену до проверки спроса и расходов.' })
  }
  return result
}
