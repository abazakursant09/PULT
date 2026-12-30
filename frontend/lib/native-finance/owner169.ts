import type { Group85 } from './plan85'
import type { Insight } from './types250'
import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import { normalize } from './normalize237'

const levers = [
  ['logistics', 'Логистика', 'Сверьте тариф, габариты и маршруты по строкам доставки.'],
  ['commission', 'Комиссия', 'Сверьте категорию товара, базу и ставку комиссии в отчёте.'],
  ['ads', 'Реклама', 'Сравните выкупы и вклад с контрольной группой без рекламы. Не отключайте кампанию по одному росту затрат.'],
] as const

export function owner169(g:Group85, sections:Insight[][], _disk?:Pick<Storage,'getItem'>):Insight[] {
  const {shop,current,before} = g
  const store = shop.id, [previous,period] = shop.periods
  const span = previous+' → '+period+' · '
  const hold = (action:string):Insight[] => [{store,status:'hold',title:'Приоритет не определён',
    detail:span+'Нет проверенной пары для сравнения.',amount:null,action}]
  if (!store.trim() || g.duplicate || !current.length || new Set(current.map(r=>r.sku)).size!==current.length)
    return hold('Сверьте магазин, наличие выгрузок и повторы SKU.')
  try { normalize(shop.periods,[]) } catch {
    return hold('Нужны два непересекающихся периода равной длины или два полных месяца.')
  }
  // The profit section is a cross-check, not a second source of gains.
  const facts = new Map<string,Insight|null>()
  for (const card of sections[0] ?? []) if (card.store===store && card.sku)
    facts.set(card.sku,facts.has(card.sku)?null:card)
  let best:Insight|undefined
  let checked = 0
  const refs = new Set<string>()
  for (const r of current) {
    const old=before.get(r.sku), fact=facts.get(r.sku)
    if (!old || !r.sku.trim() || old.sku!==r.sku || old.period!==previous || r.period!==period ||
        old.barcode!==r.barcode || old.pack!==r.pack || [old,r].some(x=>x.reason ||
          !Number.isSafeInteger(x.qty) || x.qty!<=0 || !Number.isSafeInteger(x.profit) ||
          !x.refs.some(s=>s.trim()))) continue
    if (fact===null || (fact && (fact.status!=='fact' || fact.amount!==BigInt(r.profit!)))) continue
    const a=BigInt(old.qty!), b=BigInt(r.qty!)
    const sources=[...new Set([...old.refs,...r.refs].map(s=>s.trim()).filter(Boolean))]
    for (const [field,label,step] of levers) {
      const x=old[field], y=r[field]
      if (x===null || y===null || !Number.isSafeInteger(x) || !Number.isSafeInteger(y) || x<0 || y<0) continue
      const prior=BigInt(x), now=BigInt(y)
      const atVolume=round(prior*b,a)
      let baseline=atVolume, price=''
      if (field==='commission') {
        if (![old,r].every(p=>Number.isSafeInteger(p.sales) && p.sales!>0 && p.commission!<p.sales!)) continue
        baseline=round(prior*BigInt(r.sales!),BigInt(old.sales!))
        price=', средняя цена '+rub(baseline-atVolume,true)
      }
      checked++
      for (const ref of sources) refs.add(ref)
      const effect=now-baseline
      if (effect<=0n || (best && (best.amount!>effect || (best.amount===effect && best.sku!<=r.sku)))) continue
      const metric=field==='commission'?'прежней доле комиссии в продажах':'прежних расходах на штуку'
      best={store,sku:r.sku,status:'model',amount:effect,title:label+' · '+r.sku,
        detail:span+'Продано '+a+' → '+b+' шт. Расход '+rub(prior)+' → '+rub(now)+
          ', на штуку '+rub(round(prior,a))+' → '+rub(round(now,b))+'. Изменение затрат: объём '+
          rub(atVolume-prior,true)+price+', '+(field==='commission'?'доля комиссии':'расход на штуку')+
          ' при текущем объёме '+rub(effect,true)+'. При '+metric+' расход составил бы '+rub(baseline)+
          ', вклад мог бы вырасти на '+rub(effect)+' при тех же продажах и прочих затратах.'+
          ' Источник: '+sources.join('; '),
        action:step+' Проверьте вклад за следующий сопоставимый период. Разница не доказывает причину.'}
    }
  }
  if (best) return [best]
  if (!checked) return hold('Сверьте штрихкод, упаковку, продажи в штуках, вклад и расходы по SKU за оба периода.')
  return [{store,status:'check',amount:null,title:'Нет подтверждённой экономии',
    detail:span+'По сопоставимым статьям рост сверх изменения объёма и цены не выявлен.'+
      ' Источник: '+[...refs].join('; '),
    action:'Не сокращайте расходы только из-за роста общей суммы. Сверьте следующую выгрузку.'}]
}
