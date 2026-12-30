import { review } from './director'
import { guard } from './guard240'
import { formatDriverMoney as rub, roundDriverDivision as round, skuMoneyCents } from './money'
import type { SkuDiscountEffect } from './types'
import { normalize } from './normalize237'
import { price } from './price239'
import type { Scenario } from './types240'
import type { Context, Entry, Insight, Point } from './types250'

type Card = Omit<Insight, 'sku' | 'store'>

function hold(title: string, detail: string, action: string): Card {
  return { title, detail, action, status: 'hold', amount: null }
}

function observed({ points, shop, row }: Entry): Card {
  const title = 'Наблюдаемая эластичность спроса'
  const ratios: bigint[] = []
  const valid = (p: Point) => p.refunds === 0 && Number.isSafeInteger(p.qty) && p.qty > 0 &&
    Number.isSafeInteger(p.sales) && p.sales > 0
  const last = points[points.length - 1]
  const current = row.item.pair[1]
  if (last && (last.period !== shop.periods[1] || last.qty !== current.qty || last.sales !== current.sales)) {
    return hold(title, 'История не совпадает с текущими продажами.', 'Сверьте период, выручку и количество по SKU.')
  }
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i]
    try {
      const { beforeDays, afterDays } = normalize([a.period, b.period], [])
      if (beforeDays !== afterDays) throw new Error()
    } catch {
      return hold(title, 'Длины или порядок периодов не совпадают.', 'Сверьте даты и исключите повторные периоды.')
    }
    if (!valid(a) || !valid(b)) continue
    const x = BigInt(a.qty), y = BigInt(b.qty)
    // Arc elasticity: midpoint changes of volume and gross unit price.
    const old = BigInt(a.sales) * y, next = BigInt(b.sales) * x
    if (old === next) continue
    const scale = next > old ? 1n : -1n
    ratios.push(round(10000n * (y - x) * (next + old) * scale, (x + y) * (next - old) * scale))
  }
  if (ratios.length < 3) return hold(title,
    'Изменений средней цены: ' + ratios.length + ' из необходимых 3.',
    'Добавьте равные периоды с продажами без возвратов и разными ценами.')
  ratios.sort((a, b) => a < b ? -1 : a > b ? 1 : 0)
  const mid = Math.floor(ratios.length / 2)
  const scaled = ratios.length % 2 ? ratios[mid] : round(ratios[mid - 1] + ratios[mid], 2n)
  const n = round(scaled, 100n)
  const abs = n < 0n ? -n : n
  const ratio = (n < 0n ? '−' : '') + abs / 100n + ',' + String(abs % 100n).padStart(2, '0')
  return { title, status: 'fact', amount: null,
    detail: 'Медиана дуговой эластичности: ' + ratio + '. Изменений цены: ' + ratios.length +
      '. Это связь, не доказательство влияния цены на продажи.',
    action: 'Сверьте остатки, рекламу и акции между периодами. Не переносите коэффициент в прогноз.' }
}

function outcome({ outcomes }: Entry): Card {
  const prices = outcomes.filter(o => o.kind === 'price')
  const last = prices[prices.length - 1]
  if (!last) return hold('Проверка цены после изменения', 'Нет сверенного результата изменения цены.',
    'Сохраните ценовой сценарий и загрузите следующий полный период с той же длительностью.')
  return { title: 'Проверка цены после изменения', status: 'fact', amount: last.actual,
    detail: last.period + ': вклад изменился на ' + rub(last.actual, true) + ', ожидалось ' +
      rub(last.expected, true) + '. Совпадение по времени не доказывает эффект цены.',
    action: last.actual < 0n ? 'Приостановите тест. Сверьте расходы и спрос до возврата прежней цены.' :
      'Сверьте фактический объём и комиссию с условиями сохранённого сценария.' }
}

type Evidence = { skuDiscountEffect?: SkuDiscountEffect[] }

function discount(entry: Entry, floor: bigint, current: bigint, source: Evidence): Card {
  const title = 'Кто оплачивает скидку'
  const matches = source.skuDiscountEffect?.filter(d =>
    d.sku === entry.row.item.sku && d.period === entry.shop.periods[1]) ?? []
  const evidence = matches[0]
  if (matches.length === 1 && evidence.status === 'verified' && Array.isArray(evidence.parts)) {
    const details: string[] = []
    for (const key of ['seller', 'market', 'fee'] as const) {
      const parts = evidence.parts.filter(p => p.key === key)
      if (!parts.length && key === 'fee') continue
      const p = parts[0]
      if (parts.length !== 1 || !p.refs?.some(ref => ref.trim())) break
      const net = skuMoneyCents(p.net), gross = skuMoneyCents(p.accrued), reversed = skuMoneyCents(p.reversed)
      if (net === null || gross === null || reversed === null ||
          (gross - reversed !== net && gross + reversed !== net)) break
      const label = { seller: 'Продавец', market: 'Площадка', fee: 'Комиссия отдельно' }[key]
      details.push(label + ': ' + rub(net) + ' (' + p.refs.find(ref => ref.trim()) + ')')
    }
    if (details.length >= 2 && details.length === evidence.parts.length) {
      return { title, status: 'fact', amount: null,
        detail: evidence.period + ', после сторно. ' + details.join('. ') + '.',
        action: 'Сверьте долю продавца с условиями акции. Не прибавляйте компенсацию к вкладу повторно.' }
    }
  }
  return { title, status: matches.length ? 'hold' : 'check', amount: null,
    detail: 'Разбивка не подтверждена. Без компенсации запас снижения средней цены при том же объёме: ' +
      rub(current > floor ? current - floor : 0n) + ' на единицу.',
    action: 'Сверьте по SKU и периоду доли продавца и площадки, начисления и сторно.' }
}

function cards(entry: Entry, source: Evidence): Card[] {
  const { shop, row } = entry
  const { item, cost, after } = row
  const stop = (action: string) => [hold('Цена: недостаточно данных', 'Расчёт по SKU приостановлен.', action)]
  if (item.direct || item.net !== false) return stop('Загрузите валовые продажи и отдельную комиссию по SKU.')
  if (!row.ready || typeof cost !== 'bigint' || cost < 0n) return stop('Подтвердите себестоимость единицы и вклад по SKU.')
  if (shop.profitBasis && (shop.profitBasis.filter(p => p.sku === item.sku && p.unit === item.unit).length !== 1 ||
      !shop.profitBasis.includes(item))) return stop('Сверьте артикул и единицу с исходной строкой магазина.')
  try { normalize(shop.periods, []) } catch { return stop('Загрузите два сопоставимых непересекающихся периода.') }
  if (item.pair.length !== 2 || item.pair.some(p => p.previous !== 0 || p.current !== 0 || p.refunds !== 0)) {
    return stop('Отделите возвраты и сверяйте два периода без возвратов.')
  }
  for (const p of item.pair) {
    if (![p.qty, p.sales, p.fee, p.delivery, p.ads, p.other].every(v => Number.isSafeInteger(v) && v >= 0) ||
        !p.qty || p.sales <= p.fee) return stop('Сверьте продажи, количество, комиссию и расходы в обоих отчётах.')
  }
  const now = item.pair[1]
  const qty = BigInt(now.qty), sales = BigInt(now.sales), fee = BigInt(now.fee)
  const expenses = cost * qty + BigInt(now.delivery) + BigInt(now.ads) + BigInt(now.other)
  if (sales - fee - expenses !== after) return stop('Сверьте вклад с выручкой, комиссией, расходами и себестоимостью.')
  const floor = review({ ...row, factors: {} })?.price
  if (floor == null) return stop('Сверьте выручку до комиссии и число проданных единиц.')
  const restore = price(row)
  const current = round(sales, qty)
  const base = restore?.target ?? ((sales + qty - 1n) / qty)
  const testPrice = (percent: bigint) => (sales * percent + 100n * qty - 1n) / (100n * qty)
  // A whole-kopeck rise may be absorbed by commission rounding.
  const step = (sales - 1n) / (sales - fee) + 1n
  const targets = new Set([base, testPrice(105n), testPrice(110n), base + step, base + 2n * step])
  const variants: Scenario[] = []
  for (const target of targets) {
    const revenue = target * qty
    const gain = revenue - round(revenue * fee, sales) - expenses - after
    if (gain <= 0n) continue
    const scenario = guard(shop, row, [{ kind: 'price', target, gain, title: '', detail: '' }]).list[0]
    if (scenario) variants.push(scenario)
    if (variants.length === 3) break
  }
  const result: Card[] = [
    observed(entry),
    { title: 'Минимальная цена и ориентир', status: 'model', amount: null,
      detail: 'Сейчас в среднем ' + rub(current) + ', для нулевого вклада — от ' + rub(floor) +
        ' за единицу при тех же расходах, объёме и доле комиссии.',
      action: restore ? restore.title + '. ' + restore.detail :
        'Сверьте текущую цену с минимумом. Оснований восстанавливать прежний вклад повышением цены нет.' },
    discount(entry, floor, sales / qty, source),
  ]
  if (variants.length) {
    const history = entry.outcomes.filter(o => o.kind === 'price')
    const drops = history.filter(o => o.actual < 0n)
    result.push({ title: 'Проверка цен при разном объёме', status: 'model', amount: null,
      detail: 'Изменение вклада при продажах ' + (now.qty - 1) + ' / ' + now.qty + ' / ' + (qty + 1n) + ' ед.: ' +
        variants.map(s => rub(s.model.target) + ' → ' + [s.low, s.base, s.high].map(v => rub(v, true)).join(' / ')).join('; ') + '.',
      action: drops.length ? 'После изменения цены вклад снижался в ' + drops.length + ' из ' + history.length +
        ' периодов. До нового теста проверьте остатки и расходы. Это не прогноз спроса.' :
        'Сравните варианты отдельно. Объёмы условны, не прогноз спроса. Проверьте комиссию и логистику на единицу.' })
    const chosen = variants[0]
    const { threshold, lost } = chosen
    if (threshold !== null && lost !== null) {
      result.push({ title: 'Порог продаж и откат', status: 'model', amount: null,
        detail: 'При цене ' + rub(chosen.model.target) + ' для сохранения текущего вклада ' + rub(after) +
          ' нужно от ' + threshold + ' ед. Допустимое снижение: ' + lost + ' ед. Это не гарантия безубыточности.',
        action: 'В конце равного периода верните прежнюю цену, если продано меньше ' + threshold +
          ' ед. или вклад ниже ' + rub(after) + '. Сначала сверьте наличие и расходы.' })
    } else result.push(hold('Порог продаж и откат', 'Переменный вклад при пробной цене неположительный.',
      'Не запускайте тест до сверки себестоимости и доставки.'))
  }
  result.push(outcome(entry))
  return result
}

export function pricing242(ctx: Context): Insight[] {
  return ctx.entries.flatMap(entry => cards(entry, entry.shop as Entry['shop'] & Evidence).map(card => ({
    ...card, sku: entry.row.item.sku, store: entry.shop.id,
  })))
}
