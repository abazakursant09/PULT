import { abc, xyz } from './assortment'
import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import type { Context, Entry, Insight } from './types250'

const natural = (n: number) => Number.isSafeInteger(n) && n >= 0
const min = (a: bigint, b: bigint) => a < b ? a : b
type Emit = (group: 'Реклама' | 'Ассортимент', status: Insight['status'], title: string,
  detail: string, action: string, amount?: bigint | null) => void

function eligible({ shop, row }: Entry): boolean {
  const { item, ready, cost, after } = row
  const p = item.pair[1]
  return ready && !item.direct && !!item.sku.trim() && !!item.unit.trim() &&
    typeof cost === 'bigint' && cost >= 0n && typeof after === 'bigint' &&
    !shop.partial?.rows.some(r => r.sku === item.sku) &&
    natural(p.qty) && natural(p.sales) && natural(p.ads)
}

// A trial is separate evidence: neither total sales nor attributed sales are lift.
function trial({ row }: Entry) {
  const test = row.item.trial
  const ad = test?.ads
  if (!test || !ad || row.cost === null || !natural(test.base) || !test.base ||
      ![ad.control, ad.exposed, ad.attributed, ad.spend, ad.extraCosts].every(natural) ||
      ad.attributed > ad.exposed || !ad.spend) return null
  const lift = ad.exposed - ad.control
  // Same scenario as scenario.ts, without running the unrelated price simulation.
  const margin = BigInt(test.base) - row.cost
  const costs = BigInt(ad.spend) + BigInt(ad.extraCosts)
  const gain = BigInt(lift) * margin - costs
  return { ...ad, lift, gain, margin, costs }
}

// A matched net charge is a control total, not another expense to add to SKU spend.
function reconcileAds(shop: Entry['shop'], result: Insight[]) {
  const lines = shop.lines.filter(l => l.key.startsWith('ads:'))
  const net = lines[0]
  if (lines.length !== 1 || net.key !== 'ads:net' || !natural(net.after) ||
      !net.ref?.trim() || net.basis[0] !== 'matched' || shop.periods.length !== 2) return
  const [start, end] = shop.periods[1].split('/')
  const days = (Date.parse(end) - Date.parse(start)) / 86400000 + 1
  if (days !== net.basis[1] || days < 1) return
  const basis = shop.profitBasis ?? []
  const seen = new Set<string>()
  let assigned = 0n
  for (const item of basis) {
    const spend = item.pair[1].ads
    if (!item.sku.trim() || seen.has(item.sku) || !natural(spend)) return
    seen.add(item.sku)
    assigned += BigInt(spend)
  }
  const total = BigInt(net.after)
  if (!total && !assigned) return
  const gap = total - assigned
  result.push({ group: 'Реклама', store: shop.id, status: gap === 0n ? 'fact' : 'check',
    title: gap < 0n ? 'По SKU больше, чем в отчёте рекламы' : 'Привязка расходов к товарам',
    detail: 'После зачислений ' + rub(total) + ', по SKU ' + rub(assigned) +
      (gap >= 0n ? ', без разбивки в данных ' + rub(gap) : ', превышение ' + rub(-gap)) +
      '. Это распределение затрат, не атрибуция продаж.',
    action: 'Сверьте период и зачисления: ' + net.ref + '. Не распределяйте разницу по обороту.',
    amount: gap })
}

function advertising(entry: Entry, emit: Emit) {
  const { row, outcomes } = entry
  const p = row.item.pair[1]
  const spend = BigInt(p.ads)
  const cap = row.after + spend
  const ad = trial(entry)
  const prior = outcomes.filter(o => o.kind === 'ads')
  if (!spend && !ad && !prior.length) return
  const group = 'Реклама'
  if (p.qty && !p.previous && !p.current && !p.refunds) {
    const units = BigInt(p.qty)
    emit(group, 'fact', 'Реклама на единицу товара',
      'На ' + p.qty + ' ' + row.item.unit + ': реклама ' + rub(round(spend, units)) +
      ', вклад после всех переменных затрат ' + rub(round(row.after, units)) + ' за единицу.',
      'Сравните с затратами на выкуп. Это среднее по SKU, не стоимость привлечения.')
  } else {
    emit(group, 'hold', 'Неясно число выкупов', 'Расход на рекламу — ' + rub(spend) + '.',
      'Сверьте количество выкупов и возвраты исходных заказов за период.')
  }
  if (cap < 0n) {
    emit(group, 'model', 'Даже без рекламы вклад отрицательный',
      'При тех же продажах без расхода на рекламу остаётся ' + rub(cap) + '.',
      'До запуска проверьте цену, закупку и доставку. Одной паузы в рекламе недостаточно.', cap)
  } else {
    emit(group, 'model', 'Предел рекламных расходов до нулевого вклада',
      'Всего ' + rub(cap) + ' за период при тех же продажах и прочих затратах. Сейчас ' + rub(spend) + '.',
      spend > cap ? 'Проверьте сокращение на ' + rub(spend - cap) + ' и сравните выкупы с контролем.'
        : 'Не считайте разницу свободным бюджетом: проверьте отклик на малом тесте.', cap)
  }
  if (ad) {
    const excess = Math.max(0, ad.attributed - Math.max(0, ad.lift))
    emit(group, 'check', 'Атрибуция и прирост продаж',
      'Контроль: ' + ad.control + ', показ рекламы: ' + ad.exposed + ', разница: ' + ad.lift +
      ', приписано рекламе: ' + ad.attributed + '. Сверх положительной разницы: ' + excess +
      '. Без атрибуции в группе показа: ' + (ad.exposed - ad.attributed) + '.',
      'Сверьте размер групп и окно атрибуции. Без атрибуции не значит органические продажи.')
    if (excess > 0) {
      emit(group, 'check', 'Проверить каннибализацию органических продаж',
        'Расход теста ' + rub(BigInt(ad.spend)) + ': на приписанную продажу ' +
        rub(round(BigInt(ad.spend), BigInt(ad.attributed))) + (ad.lift > 0
          ? ', на единицу прироста ' + rub(round(BigInt(ad.spend), BigInt(ad.lift))) + '.'
          : ', положительного прироста нет.'),
        'Отключите показы для контрольной группы и сравните все выкупы. Совпадение не доказывает замещение.')
    }
    const threshold = ad.margin > 0n ? (ad.costs + ad.margin - 1n) / ad.margin : null
    emit(group, 'model', ad.gain < 0n ? 'Рекламный тест ниже окупаемости' : 'Вклад рекламного теста',
      'Разница групп × ' + rub(ad.margin) + ' маржи минус ' + rub(ad.costs) +
      ' расходов: ' + rub(ad.gain) + '. ' + (threshold === null
        ? 'Нет положительной маржи на продажу.' : 'Для окупаемости нужен прирост от ' + threshold + ' ед.') +
      ' Не итог всех кампаний.',
      ad.gain < 0n ? 'Приостановите расширение теста. Сверьте комиссии, возвраты и состав групп.'
        : 'Повторите тест с контролем до увеличения бюджета.', ad.gain)
  } else if (spend) {
    emit(group, 'hold', 'Нет разделения платных и органических продаж',
      'Расход ' + rub(spend) + ', вклад SKU ' + rub(row.after) + '. Это не результат кампании.',
      'Нужны расходы кампании, выкупы по атрибуции и сопоставимые группы с показом и без него.')
  }
  for (const o of prior) {
    emit(group, 'fact', 'Итог прошлой проверки рекламы',
      o.period + ': ожидали ' + rub(o.expected, true) + ', вклад изменился на ' + rub(o.actual, true) + '.',
      'Сверьте цену и наличие за этот период. Изменение нельзя целиком приписать рекламе.', o.actual)
  }
}

function stability({ points, shop, row }: Entry): string {
  const last = points[points.length - 1]
  if (points.length < 3 || last.period !== shop.periods[1] || last.qty !== row.item.pair[1].qty ||
      points.some(p => !natural(p.qty))) return '—'
  return xyz(points.map(p => p.qty))
}

function matrix(entry: Entry, peers: Map<string, Entry>, rank: string, emit: Emit) {
  const { row, points } = entry
  const { item, before, after, cost } = row
  const [a, b] = item.pair
  const supply = item.assortment
  const group = 'Ассортимент'
  const stabilityClass = stability(entry)
  const loss = after < 0n
  emit(group, 'fact', 'Класс вклада ABC: ' + rank,
    'Вклад ' + rub(after) + '. ABC по положительному вкладу проверенных SKU магазина, не по обороту.',
    rank === 'A' ? 'Проверьте запас перед следующей поставкой.' : 'Сравните вклад с затратами на пополнение.')
  if (stabilityClass === '—') {
    emit(group, 'hold', 'XYZ пока не определён', 'Периодов в истории: ' + points.length + '.',
      'Нужны минимум три сопоставимых периода с количеством продаж, включая текущий, и ненулевой спрос.')
  } else {
    emit(group, 'fact', 'Стабильность продаж XYZ: ' + stabilityClass,
      'Количество за ' + points.length + ' периодов: ' + points.slice(-3).map(p => p.qty).join(' → ') +
      ' (последние три). Продажи ограничены наличием.',
      stabilityClass === 'Z' ? 'Сверьте всплески с акциями и перебоями поставок.' : 'Сверьте регулярность пополнений.')
  }
  if (loss) {
    emit(group, 'fact', b.sales ? 'Продажи скрывают отрицательный вклад' : 'Расходы без продаж',
      'Продажи ' + rub(BigInt(b.sales)) + ', вклад ' + rub(after) + '. Общие расходы магазина не включены.',
      'До закупки сверьте себестоимость, возвраты и расходы по SKU.', after)
  }
  const peer = supply?.peer ? peers.get(supply.peer) : undefined
  if (peer && peer !== entry && peer.row.item.unit === item.unit) {
    const [x, y] = peer.row.item.pair
    const opposite = (b.qty < a.qty && y.qty > x.qty) || (b.qty > a.qty && y.qty < x.qty)
    const mutual = peer.row.item.assortment?.peer === item.sku
    if (natural(a.qty) && natural(x.qty) && opposite && (!mutual || b.qty < a.qty)) {
      emit(group, 'check', 'Возможное замещение внутри магазина',
        item.sku + ': ' + a.qty + ' → ' + b.qty + '; ' + peer.row.item.sku + ': ' + x.qty + ' → ' + y.qty +
        '. Встречное движение не доказывает переток.',
        'Сопоставьте наличие, цены и аудитории товаров перед расширением линейки.')
    }
  }
  if (loss || supply?.peer) {
    emit(group, 'model', 'Что изменится при выводе товара',
      'Без переноса спроса и при полном исчезновении переменных затрат изменение вклада: ' +
      rub(-after, true) + '. Не учтены распродажа и списания.',
      'Сверьте обязательства по остаткам и покупки вместе с другими SKU.', -after)
  }
  if (supply && cost !== null && [supply.stock, supply.reserved, supply.incoming, supply.demand,
      supply.limit, supply.pack, supply.minimum, supply.fixed].every(natural) &&
      supply.reserved <= supply.stock && supply.pack && supply.minimum && Number.isSafeInteger(supply.netUnit)) {
    const free = supply.stock - supply.reserved
    const gap = Math.max(0, supply.demand - free - supply.incoming)
    const packs = Math.floor(Math.min(gap, supply.limit) / supply.pack) * supply.pack
    const units = packs >= supply.minimum ? packs : 0
    const effect = BigInt(units) * (BigInt(supply.netUnit) - cost) - BigInt(supply.fixed)
    emit(group, 'model', 'Предел пополнения: ' + units + ' ' + item.unit,
      'На ' + supply.asOf + ': свободно ' + free + ', в пути ' + supply.incoming + ', нехватка ' + gap +
      ', лимит ' + supply.limit + '. До распределения общего бюджета и лимита поставщика.',
      units && effect > 0n && !loss && !supply.peer ? 'Проверьте бюджет партии и срок поставки.'
        : 'Не расширяйте партию без проверки минимального заказа, замещения и маржи.')
  } else if (after > 0n) {
    emit(group, 'hold', 'Предел роста не рассчитан', 'Вклад ' + rub(after) + ' не гарантирует доступный объём.',
      'Укажите запас, резерв, поставки в пути, спрос, кратность и доступный лимит поставщика.')
  }
  const strategy = loss ? (before < 0n ? 'Проверить вывод из матрицы' : 'Разобрать первый убыток')
    : after === 0n ? 'Проверить безубыточность' : stabilityClass === 'Z' ? 'Тестировать малыми партиями'
      : rank === 'A' && stabilityClass === 'X' ? 'Защитить наличие' : 'Сверить объём следующей партии'
  emit(group, 'check', strategy, 'ABC / XYZ: ' + rank + ' / ' + stabilityClass + '. Вклад ' + rub(after) + '.',
    loss ? 'Остановите расширение до проверки замены товара и цены выхода.'
      : 'Сопоставьте прогноз с резервами и сроком поставки. Класс не задаёт размер заказа.')
}

function reallocate(entries: Entry[], result: Insight[]) {
  let donor: Entry | undefined, recipient: Entry | undefined
  let release = 0n, room = 0n
  for (const entry of entries) {
    const evidence = trial(entry)
    if (!evidence) continue
    const { after, item } = entry.row
    const spend = BigInt(item.pair[1].ads)
    const cut = min(spend, min(-after, BigInt(evidence.spend)))
    if (evidence.gain < 0n && cut > release) {
      donor = entry
      release = cut
    }
    const headroom = min(spend, min(after, BigInt(evidence.spend)))
    if (evidence.gain > 0n && evidence.lift > 0 && evidence.attributed <= evidence.lift && headroom > room) {
      recipient = entry
      room = headroom
    }
  }
  if (!donor || !recipient) return
  const amount = min(release, room)
  const linked = donor.row.item.assortment?.peer === recipient.row.item.sku ||
    recipient.row.item.assortment?.peer === donor.row.item.sku
  result.push({
    group: 'Реклама', store: donor.shop.id, sku: donor.row.item.sku, status: linked ? 'check' : 'model',
    title: 'Проверить перенос рекламного бюджета',
    detail: donor.row.item.sku + ' → ' + recipient.row.item.sku + ': до ' + rub(amount) +
      ' без увеличения бюджета. Ограничено расходами тестов, убытком и вкладом получателя. Это не экономия.',
    action: linked ? 'Сначала проверьте замещение: сравните суммарный вклад обоих SKU с контролем.'
      : 'Проверьте остатки и повторите тест с контролем. Не переносите весь бюджет сразу.', amount,
  })
}

export function promotion243(ctx: Context): Insight[] {
  const result: Insight[] = []
  const checked = new Set<string>()
  for (const shop of ctx.shops) {
    const id = JSON.stringify([shop.market, shop.id, shop.periods])
    if (checked.has(id)) continue
    checked.add(id)
    reconcileAds(shop, result)
  }
  const groups = new Map<string, Entry[]>()
  for (const entry of ctx.entries) {
    const { shop } = entry
    const key = JSON.stringify([shop.market, shop.id, shop.periods])
    const group = groups.get(key) ?? []
    group.push(entry)
    groups.set(key, group)
  }
  for (const entries of groups.values()) {
    const counts = new Map<string, number>()
    for (const { row: { item } } of entries) counts.set(item.sku, (counts.get(item.sku) ?? 0) + 1)
    const usable: Entry[] = []
    for (const entry of entries) {
      const sku = entry.row.item.sku
      if (eligible(entry) && counts.get(sku) === 1) usable.push(entry)
      else if (counts.has(sku)) {
        counts.delete(sku)
        result.push({ group: 'Ассортимент', store: entry.shop.id, sku, status: 'hold', amount: null,
          title: 'Нет однозначного вклада товара', detail: 'SKU исключён из ABC и расчёта рекламного предела.',
          action: 'Сверьте дубли SKU, полноту начислений и себестоимость за оба периода.' })
      }
    }
    const ranks = abc(usable.map(e => e.row.after))
    const peers = new Map(usable.map(e => [e.row.item.sku, e]))
    usable.forEach((entry, i) => {
      const emit: Emit = (group, status, title, detail, action, amount = null) => {
        result.push({ store: entry.shop.id, sku: entry.row.item.sku, group, status, title, detail, action, amount })
      }
      advertising(entry, emit)
      matrix(entry, peers, ranks[i], emit)
    })
    reallocate(usable, result)
  }
  return result
}
