import { classify, optimize, type Entry as StockEntry } from './assortment'
import { line, stamp } from './stock-calendar'
import { freight } from './freight239'
import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import type { Context, Entry, Insight } from './types250'

const count = (n: number) => Number.isSafeInteger(n) && n >= 0
const key = ({ shop, row }: Entry) => JSON.stringify([shop.market, shop.id, row.item.sku])
type Calendar = NonNullable<ReturnType<typeof line>>
type Add = (title: string, status: Insight['status'], detail: string, action: string, amount?: bigint) => void

function warehouses(e: Entry, calendar: Calendar | null, add: Add) {
  const { points, outcomes, row } = e
  const [a, b] = row.item.pair
  const unit = (p: typeof a) => count(p.delivery) && count(p.qty) && p.qty > 0
    ? round(BigInt(p.delivery), BigInt(p.qty)) : null
  const last = unit(b)
  const prior = unit(a)
  const delivery = count(b.delivery) ? rub(BigInt(b.delivery)) : 'нет суммы'
  add('География заказов', 'hold', `Продано: ${b.qty} ед. Магазин не определяет регион покупателя.`,
    'Свяжите отправления с регионом получения и складом отгрузки, затем сравните долю местных заказов.')
  add('Хранение и доставка', calendar ? 'model' : 'hold',
    `Доставка за период: ${delivery}. ` + (calendar
      ? `Хранение залежавшегося излишка за 30 дней: ${rub(calendar.hold)} по ставке ${rub(BigInt(calendar.t.daily))} за ед. в день. Это не начисление.`
      : 'Ставка хранения или объём залежавшегося остатка не подтверждены.'),
    'Сверьте ставку и платные дни с актом хранения отдельно от доставки.')
  const route = freight(row)
  add('Маршруты поставки', route?.target != null ? 'model' : route ? 'check' : 'hold', (route?.target != null
    ? `Предел доставки без убытка при текущих продажах: ${rub(route.target)}/ед. `
    : route?.detail ?? `Доставка: ${delivery}. `) + (route?.gain && route.target != null
      ? `При прежней ставке на единицу разница ${rub(route.gain)}. ` : '') + 'Нет тарифа отдельного маршрута.',
    'Запросите тарифы от склада до одного региона на одинаковый объём с учётом приёмки и возвратов.')
  const rising = prior !== null && last !== null && last > prior
  add('Проверка габаритов', prior !== null && last !== null ? 'check' : 'hold',
    (prior !== null && last !== null ? `Доставка на проданную единицу: ${rub(prior)} → ${rub(last)}. ` : '') +
    'Без замеров нельзя подтвердить ошибку тарифа.',
    rising ? 'Сравните длину, ширину, высоту и вес упаковки с обмером площадки и тарифной ступенью.'
      : 'Перед сменой упаковки сопоставьте её стоимость и тариф по новому объёму с текущими.')
  const move = calendar?.options.find(o => o.key === 'move')
  add('Перемещение излишка', move ? 'model' : 'hold', move
    ? `${move.units} ед. за ${move.days} дн. По условиям перемещения эффект против хранения: ${rub(move.gain, true)}. Спрос получателя не подтверждён.`
    : 'Нет подтверждённого перемещаемого излишка или условий перевозки.',
    'Сверьте свободный остаток донора, дефицит получателя, срок и плату за перемещение.')
  const facts = outcomes.filter(o => o.kind === 'freight')
  const fact = facts[facts.length - 1]
  const recent = points.slice(-3).filter(p => count(p.delivery) && count(p.qty) && p.qty > 0)
  const trend = recent.map(p => p.period + ': ' + rub(round(BigInt(p.delivery), BigInt(p.qty))))
  add('Контроль изменений доставки', fact ? 'fact' : trend.length >= 2 ? 'check' : 'hold',
    fact ? `${fact.period}: ожидали ${rub(fact.expected, true)}, изменение по факту ${rub(fact.actual, true)}. Причина не установлена.`
      : trend.length >= 2 ? `Расход на проданную единицу: ${trend.join('; ')}. Состав отправлений мог измениться.`
        : 'Нужны два полных периода с продажами и расходами на доставку.',
    'Сравните следующий полный период по тем же направлениям, отдельно проверьте возвраты.')
}

export function supply245(ctx: Context): Insight[] {
  const result: Insight[] = []
  // Shop lines can include totals and their components. Never sum or allocate them to SKUs.
  const sources = new Set<string>()
  for (const shop of ctx.shops) {
    for (const l of shop.lines) {
      const source = JSON.stringify([shop.market, shop.id, l.key, l.ref])
      if (sources.has(source) || !l.ref?.trim() || !count(l.before) || !count(l.after)) continue
      const label = l.key + ' ' + l.title
      const topic = /упаков|packing|packaging/i.test(label) ? 'Упаковка'
        : /хранени|складск|storage|warehouse/i.test(label) ? 'Складские расходы'
        : /маршрут|route/i.test(label) ? 'Маршрут'
        : /регион|географ|локализац|region|geography/i.test(label) ? 'География заказов' : ''
      if (!topic) continue
      sources.add(source)
      const geography = topic === 'География заказов'
      const monetary = /^(packing|packaging|storage|warehouse|route)(:cost)?$/i.test(l.key) ||
        /расход|стоимость|начислен|плата за|₽/i.test(l.title)
      result.push({ group: 'Склады', store: shop.id, status: 'check', amount: null,
        title: topic + ' · ' + l.title,
        detail: (geography || !monetary ? `${l.before} → ${l.after}` : `${rub(BigInt(l.before))} → ${rub(BigInt(l.after))}`) +
          ` · ${l.ref}. Строка магазина, не распределена по товарам.`,
        action: geography ? 'Сверьте единицу показателя и долю местных отправлений по складам.'
          : topic === 'Упаковка' ? 'Сверьте число упаковок и цену за штуку. Не включайте повторно в себестоимость.'
            : 'Сверьте склад, тариф и объём услуг по строке акта.' })
    }
  }
  const entries = new Map<string, Entry>()
  const duplicates = new Set<string>()
  for (const e of ctx.entries) {
    const id = key(e)
    if (entries.has(id)) duplicates.add(id)
    entries.set(id, e)
  }
  const stock: StockEntry[] = []
  for (const [id, e] of entries) {
    const { shop, row } = e
    const { sku, unit, assortment: d } = row.item
    if (duplicates.has(id) || !row.ready || row.cost === null || row.cost < 0n ||
        (shop.profitBasis && !shop.profitBasis.includes(row.item)) || !d ||
        ![d.stock, d.reserved, d.incoming, d.demand, d.limit, d.pack, d.minimum, d.fixed, d.revenue].every(count) ||
        !Number.isSafeInteger(d.netUnit) || !d.pack || d.reserved > d.stock ||
        !d.series.length || !d.series.every(count) || !/^\d{4}-\d\d-\d\d$/.test(d.asOf) ||
        !Number.isFinite(Date.parse(d.asOf)) || new Date(d.asOf).toISOString().slice(0, 10) !== d.asOf) continue
    stock.push({ id, shop: shop.id, market: shop.market, sku, unit, data: d,
      cost: row.cost, before: row.before, after: row.after })
  }
  const rows = classify(stock)
  const byId = new Map(rows.map(r => [r.id, r]))
  const safe = ctx.snapshot?.safe
  const linked = rows.filter(r => r.data.supplierSku?.trim())
  const plan = safe != null && count(safe) && !ctx.snapshot?.gap
    ? optimize(linked, BigInt(safe), 0n) : null
  const orders = new Map<string, { units: bigint; spend: bigint; parts: string[] }>()
  for (const [id, e] of entries) {
    const { shop, row, points } = e
    const sku = row.item.sku
    const writer = (group: string): Add => (title, status, detail, action, amount) => {
      result.push({ group, sku, store: shop.id, title, status, detail, action, amount: amount ?? null })
    }
    const add = writer('Закупки')
    const r = byId.get(id)
    const d = r?.data
    const qty = plan?.plan.get(id) ?? 0
    const t = d?.calendar
    const calendar = r && t && r.data.series.length >= 2 &&
      [t.production, t.shipping, t.intake, t.aged, t.daily].every(count) &&
      Object.values(t.offers).every(o => o && [o.price, o.limit, o.days, o.fee].every(count)) &&
      (!r.data.incoming || (t.eta !== null && count(t.eta) && t.eta > 0)) ? line(r, qty) : null
    if (duplicates.has(id) || (shop.profitBasis && !shop.profitBasis.includes(row.item))) {
      for (const group of ['Закупки', 'Склады']) writer(group)('Связь с товаром', 'hold',
        'Строка повторяется или не принадлежит магазину.', 'Сверьте магазин и оставьте одну строку на артикул.')
      continue
    }
    warehouses(e, calendar, writer('Склады'))
    const history = points.slice(-4).map(p => p.qty).join(' → ')
    if (!d || !r) {
      add('Спрос и остатки', 'hold', `Продажи по периодам: ${history || 'нет истории'}. Продажи не показывают дни отсутствия товара.`,
        'Сверьте себестоимость, остаток и резерв на дату, приход в пути, недельный спрос и размер упаковки.')
      continue
    }
    const free = d.stock - d.reserved
    const latest = points[points.length - 1]
    const priorYear = latest && points.find(p => /^\d{4}-\d\d-\d\d\/\d{4}-\d\d-\d\d$/.test(p.period) &&
      p.period.replace(/\d{4}(?=-\d\d-\d\d)/g,
      year => String(Number(year) + 1).padStart(4, '0')) === latest.period && p !== latest)
    const peak = d.series.reduce((a, b) => Math.max(a, b), 0)
    const peakGap = Math.max(0, peak - free)
    add('Сезонный спрос', priorYear ? 'check' : 'model',
      (priorYear ? `Продажи за тот же период год назад: ${priorYear.qty} → ${latest.qty} ед. `
        : 'Нет сопоставимого периода год назад. ') +
      `При повторе недельного пика ${peak} ед. без прихода не хватит ${peakGap} ед. Это не прогноз.`,
      'Сверьте календарь акций и дни без остатка до изменения партии.')
    add('Спрос и риск дефицита', calendar ? 'model' : 'check',
      `${d.asOf}: свободно ${free} ед., в пути ${d.incoming}. Продажи: ${history || 'нет истории'}. Спрос: ${d.demand} ед./нед. ` +
      (calendar ? (calendar.firstMiss ? `Без новой закупки первая нехватка ${stamp(d.asOf, calendar.firstMiss)}.`
        : 'На 30 дней дефицита не видно.') : 'Без графика прихода дата дефицита неизвестна.'),
      'Сверьте дни нулевого остатка: продажи в эти дни могут занижать спрос.')
    add('Страховой запас', calendar ? 'model' : 'hold', calendar
      ? `${calendar.buffer} ед. по разбросу спроса за ${d.series.length} нед. и сроку поставки ${calendar.lead} дн. Это не гарантия наличия.`
      : 'Для расчёта нужны минимум две недели наблюдений и график прихода.', 'Сверьте недельный ряд, сроки производства, перевозки и приёмки.')
    add('Дата повторного заказа', calendar ? 'model' : 'hold', calendar
      ? calendar.trigger ? `Расчётный срок: ${stamp(d.asOf, calendar.due)}. ${calendar.due <= 0 ? 'Срок уже наступил.' : 'При неизменном спросе.'}`
        : 'За 30 дней запас не опускается ниже страхового.'
      : 'Нельзя определить день пересечения страхового запаса.',
      'Подтвердите дату прихода товара в пути и срок новой поставки до размещения заказа.')
    const code = d.supplierSku?.trim()
    const priced = !!code && !!plan && !r.hold
    add('Упаковки и бюджет', priced ? 'model' : 'hold',
      `Нехватка на неделю: ${r.gap} ед. В пачке ${d.pack}, минимум ${d.minimum}. ` +
      (priced ? `В плане ${qty / d.pack} пач. Фиксированные расходы: ${rub(BigInt(qty ? d.fixed : 0))}. Общий предел сценария ${rub(BigInt(safe!))}, не выделенный бюджет.`
        : 'Покупка не рассчитана.'),
      !code ? 'Подтвердите артикул поставщика и единицу товара.' : r.hold
        ? 'Проверьте маржу, себестоимость и взаимозаменяемость товаров.'
        : !plan ? 'Сверьте денежный резерв, даты остатков и общие лимиты поставщика.'
          : 'Проверьте доступные партии и закупочную цену до оплаты.')
    add('Излишек запаса', calendar ? 'model' : 'check', calendar
      ? `После 30 дней спроса и страхового запаса остаётся до ${calendar.surplus} залежавшихся ед. по ${rub(r.cost)}.`
      : `Сверх недельного спроса: ${r.excess} ед. Это не подтверждённый неликвид.`,
      'Сверьте возраст партий и резерв перед сокращением закупки.')
    if (!code || !qty) continue
    const order = orders.get(d.supplierSku) ?? { units: 0n, spend: 0n, parts: [] }
    order.units += BigInt(qty)
    order.spend += BigInt(qty) * r.cost + BigInt(d.fixed)
    order.parts.push(`${shop.label} · ${sku}: ${qty}`)
    orders.set(d.supplierSku, order)
  }
  for (const [code, order] of orders) result.push({
    group: 'Закупки', title: 'Сводный заказ · ' + code, status: 'model', amount: -order.spend,
    detail: `${order.units} ед. на ${rub(order.spend)} по себестоимости с фиксированными расходами. ${order.parts.join('; ')}.`,
    action: 'Подтвердите цену и остаток у поставщика. Разные артикулы не объединены.',
  })
  if (!orders.size && entries.size) result.push({
    group: 'Закупки', title: 'Сводный заказ', status: 'hold', amount: null,
    detail: 'Нет выбранных партий с подтверждённым артикулом поставщика.',
    action: 'Проверьте привязку артикула, общий лимит, кратность и доступный бюджет.',
  })
  return result
}
