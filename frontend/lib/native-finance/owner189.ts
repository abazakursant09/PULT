import type { Group85 } from './plan85'
import type { Insight } from './types250'
import { compute82 } from './profit82'
import { formatDriverMoney as rub } from './money'

export function owner189(g:Group85,sections:Insight[][],_disk?:Pick<Storage,'getItem'>):Insight[] {
  const {shop,current} = g
  const store = shop.id, period = shop.periods[1]
  const cards = (i:number) => (sections[i]??[]).filter(c=>c.store===store)
  const lines = cards(0), totals = cards(5)
  const bySku = new Map(lines.map(c=>[c.sku,c]))
  const ids = new Set(current.map(r=>r.sku))
  const raw = shop.native81?.filter(r=>r.period===period)
  const scope = {store,title:'Сверка вклада по SKU',amount:null}
  if (g.duplicate || ids.size!==current.length || bySku.size!==lines.length || totals.length>1 ||
      (raw && new Set(raw.map(r=>r.sku)).size!==raw.length))
    return [{...scope,status:'hold',detail:period+' · Повтор SKU или итога. Суммы не складывались.',
      action:'Уберите дубли строк и повторные выгрузки магазина.'}]

  let valid=0, costs=0, evidence=0, gaps=0, unexplained=0
  let total=0n, residual=0n
  let problem='', check=''
  const refs = new Set<string>()
  for (const r of current) {
    const proof = r.refs.map(s=>s.trim()).filter(Boolean)
    proof.forEach(s=>refs.add(s))
    if (proof.length) evidence++
    const c = bySku.get(r.sku)
    const missing = !Number.isSafeInteger(r.unit) || r.unit!<=0 || !Number.isSafeInteger(r.cogs) ||
      !Number.isSafeInteger(r.extra) || r.extra!<0
    if (missing) costs++
    const computed = compute82(r).profit
    if (missing || computed===null || !Number.isSafeInteger(r.qty) || r.qty!<=0 ||
        BigInt(r.unit!)*BigInt(r.qty!)!==BigInt(r.cogs!) || computed!==r.profit ||
        r.period!==period || c?.status!=='fact' || c.amount!==BigInt(computed)) {
      problem ||= r.sku
      continue
    }
    valid++
    total+=BigInt(computed)
    const fees = [r.commission,r.ads,r.logistics,r.storage,r.other,r.refunds]
    if (!Number.isSafeInteger(r.sales) || r.sales!<0) {
      gaps++
      check ||= r.sku
      continue
    }
    let rest = BigInt(r.sales!)-BigInt(r.net!)
    if (fees.some(n=>!Number.isSafeInteger(n)||n!<0)) { gaps++; check ||= r.sku }
    for (const n of fees) if (n!==null && Number.isSafeInteger(n) && n>=0) rest-=BigInt(n)
    if (rest!==0n) { unexplained++; residual+=rest; check ||= r.sku }
  }
  const count = current.length
  const coverage = raw && (raw.length!==count || raw.some(r=>!ids.has(r.sku)))
  const errors = !count || coverage || valid!==count || lines.length!==count || totals[0]?.status!=='fact' ||
      totals[0].amount!==total
  const detail = period+' · Сверено '+valid+' из '+count+' SKU. Со ссылками: '+evidence+
    '. Без полных затрат: '+costs+'. '+(errors?'Общий вклад не подтверждён.':
      'Итог совпал. Неполная разбивка: '+gaps+'. '+(gaps?'Общий остаток не подтверждён.':
      'Продажи минус начисления и удержания: '+rub(residual)+'. Расхождений по SKU: '+unexplained+
      '. Повторно не вычитать.'))+
    (refs.size?' Источник: '+[...refs].join('; '):'')
  const action = coverage?'Сверьте охват SKU с исходной выгрузкой.':
    costs?'Укажите себестоимость и допрасходы, включая явный ноль.':
    evidence<count?'Восстановите ссылки на строки XLSX.':
    errors?'Сверьте начисления минус себестоимость и допрасходы с карточками SKU и итогом.':
    gaps||unexplained?'Сверьте продажи, удержания и корректировки по строкам XLSX.':
    'Перед выводом учтите налоги и постоянные расходы. Вклад не равен чистой прибыли.'
  return [{...scope,status:errors?'hold':gaps||unexplained?'check':'fact',detail,
    action:(problem||check?'SKU '+(problem||check)+': ':'')+action}]
}
