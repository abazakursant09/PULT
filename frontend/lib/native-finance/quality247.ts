import { formatDriverMoney } from './money'
import type { PulseShop } from './types'
import type { Context, Insight, Point } from './types250'

// Only the fields exposed by the returns register. A case status is not a buyer's reason.
type Case = {
  sku: string | null; order: string | null; ref: string
  status: 'open' | 'closed' | 'review' | 'hold'
  outstanding: number | null; fees?: { net: number | null }
}
type Prevention = {
  quality?:{cards:{supplier:string;batch:string;inspected:number;defects:number;receipt:string;act:string;effect?:number;expense?:number}[]}
  follow?:{sold?:number;gross?:number;expense?:number;net?:number;source?:string}
  sku: string; blocked: boolean; top: string | null; count: number
  refs: string[]; source: string
}
type Inspection = { batch: string; inspected: number; defects: number; loss: number; ref: string }
type Window223 = { start: string; end: string; sold: number; returned: number; cost: number; ref: string }
// Optional shop-local evidence, keyed by SKU. Amounts are integer kopecks.
export type Evidence247 = {
  reviews?: { id: string; date: string; rating: number; issue: string; ref: string }[]
  lots?: { supplier: string; previous: Inspection; current: Inspection; expense: number }
  followup?: { measure: string; date: string; before: Window223; after: Window223; expense: number }
}
export type QualityShop247 = PulseShop & {
  returns219?: { items: Case[]; prevention?: Prevention[]; omitted?: number }
  quality247?: Record<string, Evidence247>
}

const valid = (n: number) => Number.isSafeInteger(n) && n >= 0
const named = (s: string) => typeof s === 'string' && !!s.trim()
const day = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s

function complaints(reviews: Evidence247['reviews']): Insight | null {
  if (!reviews?.length) return null
  const unique = new Map<string, typeof reviews[number]>()
  for (const review of reviews) {
    if (!named(review.id) || !day(review.date) || !named(review.ref) || !named(review.issue) ||
        !valid(review.rating) || review.rating < 1 || review.rating > 5) return null
    const prior = unique.get(review.id)
    if (prior && (prior.rating !== review.rating || prior.issue !== review.issue ||
        prior.date !== review.date)) return null
    unique.set(review.id, review)
  }
  const counts = new Map<string, number>()
  for (const r of unique.values()) counts.set(r.issue, (counts.get(r.issue) ?? 0) + 1)
  const [issue, count] = [...counts].sort((a, b) => b[1] - a[1])[0]
  const sample = [...unique.values()].find(r => r.issue === issue)!
  return { title: 'Жалобы в отзывах: ' + issue, status: 'check', amount: null,
    detail: count + ' из ' + unique.size + ' отзывов с замечаниями. ' + sample.date + ' · ' +
      sample.rating + '/5 · ' + sample.ref + '. Отзыв не подтверждает дефект.',
    action: 'Проверьте замечание по карточке и актам осмотра, затем ответьте покупателю.' }
}

function lots(data: Evidence247['lots']): Insight | null {
  if (!data) return null
  const { supplier, previous: a, current: b, expense } = data
  if (!named(supplier) || !valid(expense) || ![a, b].every(x => x && named(x.batch) &&
      named(x.ref) && valid(x.inspected) && x.inspected > 0 && valid(x.defects) &&
      x.defects <= x.inspected && valid(x.loss)) || a.batch === b.batch || a.ref === b.ref) return null
  const net = BigInt(a.loss) * BigInt(b.inspected) / BigInt(a.inspected) - BigInt(b.loss) - BigInt(expense)
  return { title: 'Партии поставщика: ' + supplier, status: 'fact', amount: net,
    detail: [a, b].map(x => x.batch + ': брак ' + x.defects + '/' + x.inspected + ' · ' + x.ref).join('; ') +
      '. Разница потерь на текущий объём после затрат: ' + formatDriverMoney(net, true) +
      '. Не доказывает вину поставщика.',
    action: 'Сверьте виды дефектов и компенсации по актам обеих закрытых партий.' }
}

function followup(data: Evidence247['followup']): Insight | null {
  if (!data) return null
  const { measure, date, before: a, after: b, expense } = data
  if (!named(measure) || !day(date) || !valid(expense) || ![a, b].every(x => x &&
      day(x.start) && day(x.end) && x.start <= x.end && named(x.ref) && valid(x.sold) &&
      x.sold > 0 && valid(x.returned) && valid(x.cost)) || a.end >= date || b.start < date ||
      a.ref === b.ref) return null
  const net = BigInt(a.cost) * BigInt(b.sold) / BigInt(a.sold) - BigInt(b.cost) - BigInt(expense)
  return { title: 'После меры: ' + measure, status: 'fact', amount: net,
    detail: 'Обратная доставка на ' + b.sold + ' продаж за вычетом затрат на меру: ' +
      formatDriverMoney(net, true) + '. ' + a.ref + ' → ' + b.ref + '. Причинная связь не доказана.',
    action: 'Повторите сверку после закрытия следующего окна возвратов.' }
}

function warning(points: Point[]): Insight {
  const a = points[points.length - 2], b = points[points.length - 1]
  if (!a || !b || ![a.refunds, b.refunds].every(Number.isSafeInteger)) {
    return { title: 'Ранний сигнал по возвратам', status: 'hold', amount: null,
      detail: 'Нельзя сравнить суммы возвратов за два периода.',
      action: 'Добавьте детализацию возвратов по SKU за два полных сопоставимых периода.' }
  }
  const before = BigInt(Math.abs(a.refunds)), after = BigInt(Math.abs(b.refunds))
  return {
    title: after > before ? 'Выросла сумма возвратов' : 'Сумма возвратов не выросла',
    status: after > before ? 'check' : 'fact', amount: null,
    detail: a.period + ': ' + formatDriverMoney(before) + '; ' + b.period + ': ' +
      formatDriverMoney(after) + '. Это не убыток и не доля брака.',
    action: 'Сопоставьте количество возвратов с продажами и проверьте изменение цены.',
  }
}

function costs(rows: Case[], incomplete: boolean): Insight {
  const orders = new Set<string>(), refs = new Set<string>()
  let exposure = 0n, freight = 0n
  for (const row of rows) {
    const order = row.order?.trim(), ref = row.ref?.trim()
    const fee = row.fees?.net, balance = row.outstanding
    if (!order || !ref || orders.has(order) || refs.has(ref) ||
        (row.status !== 'open' && row.status !== 'closed') ||
        balance == null || !Number.isSafeInteger(balance) || balance < 0 ||
        (row.status === 'closed') !== (balance === 0) ||
        fee == null || !Number.isSafeInteger(fee)) {
      incomplete = true
      break
    }
    orders.add(order)
    refs.add(ref)
    exposure += BigInt(balance)
    freight += BigInt(fee)
  }
  if (incomplete || !orders.size) return {
    title: 'Полные затраты на возвраты', status: 'hold', amount: null,
    detail: 'Нет однозначной сверки всех заказов, компенсаций и логистики.',
    action: 'Сверьте номера заказов, акты приёмки, себестоимость, компенсации и начисления за оба направления.',
  }
  return {
    title: 'Затраты по сверенным возвратам', status: 'fact', amount: exposure + freight,
    detail: 'Непокрытый остаток ' + formatDriverMoney(exposure) + ', логистика нетто ' +
      formatDriverMoney(freight) + '. ' + [...refs].join('; ') + '. Возврат покупателю не прибавлен.',
    action: 'Проверьте зачёты перевозчика и незакрытые компенсации по этим заказам.',
  }
}

export function quality247(ctx: Context): Insight[] {
  const result: Insight[] = []
  for (const shop of ctx.shops) {
    const { returns219: register, quality247: evidence } = shop as QualityShop247
    const cases = register?.items ?? [], reasons = register?.prevention ?? []
    const entries = ctx.entries.filter(e => e.shop.id === shop.id && e.shop.market === shop.market)
    const skus = new Set([...Object.keys(evidence ?? {}), ...cases.map(r => r.sku), ...reasons.map(r => r.sku),
      ...entries.filter(e => e.points.some(p => p.refunds !== 0)).map(e => e.row.item.sku)])
    for (const sku of skus) {
      if (!sku) continue
      const data = evidence?.[sku]
      const add = (insight: Insight) => result.push({ ...insight, sku, store: shop.label })
      const matches = reasons.filter(r => r.sku === sku)
      const reason = matches.length === 1 ? matches[0] : undefined
      if (reason && reason.blocked === false && reason.top?.trim() && reason.source?.trim() &&
          Number.isSafeInteger(reason.count) && reason.count > 0 && reason.refs?.some(r => r.trim())) {
        add({ title: 'Причина в реестре: ' + reason.top, status: 'fact', amount: null,
          detail: reason.source + ' · ' + reason.refs.join('; ') + '. Указано случаев: ' +
            reason.count + '. Это не подтверждает вину поставщика.',
          action: 'Сверьте причину с актами осмотра и проверьте описание товара в карточке.' })
      } else {
        add({ title: 'Причина возврата не подтверждена', status: 'hold', amount: null,
          detail: 'Статус расчётов не объясняет возврат покупателя.',
          action: 'Привяжите код причины и строку отчёта к заказу и SKU.' })
      }
      const rows = cases.filter(r => r.sku === sku)
      add(costs(rows, !!register?.omitted || cases.some(r => !r.sku ||
        (r.sku !== sku && rows.some(item => item.ref === r.ref)))))
      add(complaints(data?.reviews) ?? { title: 'Жалобы в отзывах', status: 'hold', amount: null,
        detail: 'Реестр возвратов не содержит текстов отзывов или оценок покупателей.',
        action: 'Сопоставьте с SKU дату, оценку, текст и номер отзыва. Отделите жалобы на доставку.' })
      const cards=reason?.blocked===false?reason.quality?.cards??[]:[]
      const linkedLots=cards.filter(c=>named(c.act)&&named(c.receipt)&&named(c.supplier)&&named(c.batch)&&
        valid(c.inspected)&&c.inspected>0&&valid(c.defects)&&c.defects<=c.inspected&&
        cards.filter(k=>k.batch===c.batch&&k.supplier===c.supplier).length===1)
      for(const c of linkedLots)add({title:c.supplier+' · партия '+c.batch,status:'fact',amount:null,
        detail:'Дефектов по акту: '+c.defects+' из '+c.inspected+'. '+c.receipt+' · '+c.act,
        action:'Сверьте остатки партии с актом осмотра.'})
      if(!linkedLots.length)add(lots(data?.lots) ?? { title: 'Партия поставщика', status: 'hold', amount: null,
        detail: 'По SKU нельзя определить партию или долю дефектных единиц.',
        action: 'Свяжите заказ с поставщиком и номером партии, внесите число осмотренных единиц и дефектов.' })
      const linked = entries.filter(e => e.row.item.sku === sku)
      add(warning(linked.length === 1 ? linked[0].points : []))
      const f=reason?.blocked===false?reason.follow:null
      if(f&&f.net!=null&&f.gross!=null&&f.expense!=null&&f.source&&named(f.source)&&valid(f.expense)&&
        Number.isSafeInteger(f.net)&&Number.isSafeInteger(f.gross)&&f.net===f.gross-f.expense){
        add({title:'Эффект меры по возвратам',status:'model',amount:BigInt(f.net),
          detail:'Изменение расходов на сопоставимом объёме: '+formatDriverMoney(BigInt(f.gross))+' минус затраты '+formatDriverMoney(BigInt(f.expense))+'. '+f.source,
          action:'Проверьте эффект в следующем периоде. Это сравнение, не доказательство причины.'})
      }else add(followup(data?.followup) ?? { title: 'Эффект меры по возвратам', status: 'hold', amount: null,
        detail: 'Изменение общей доставки не показывает экономию на обратной перевозке.',
        action: 'Укажите дату и стоимость меры, продажи и обратную доставку до и после неё.' })
    }
  }
  return result
}
