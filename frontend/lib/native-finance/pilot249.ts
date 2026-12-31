import type { Group85 } from './plan85'
import type { Insight } from './types250'
import { track134 } from './track134'
import { formatDriverMoney as rub, roundDriverDivision as round } from './money'

const fields = ['commission','storage','other','logistics','ads'] as const
const valid = (v:number|null):v is number => Number.isSafeInteger(v) && v!==null && v>=0

export function pilot249(g:Group85,sections:Insight[][],_disk?:Pick<Storage,'getItem'>):Insight[] {
  const store=g.shop.id, period=g.shop.periods[1]
  const first=sections.slice(30,36).map(rows=>rows.filter(r=>r.store===store))
  // Revalidate against this shop's documents rather than accepting stale evidence by SKU.
  const audit=track134([g],null,{},first)
  const blocked=audit.find(c=>c.title==='Сверка приостановлена')
  if (blocked) return [blocked]
  const current=new Map(g.current.map(r=>[r.sku,r]))
  const risks=audit.flatMap(card=>{
    if (!card.sku || card.title!=='Рост расходов на штуку') return []
    const a=g.before.get(card.sku)!, b=current.get(card.sku)!
    const n=BigInt(a.qty!), m=BigInt(b.qty!)
    // Same largest comparable charge as track134, at today's volume, not a refund.
    let diff=0n
    for (const key of fields) {
      const x=a[key], y=b[key]
      if (!valid(x)||!valid(y)) continue
      const delta=BigInt(y)*n-BigInt(x)*m
      if (delta>diff) diff=delta
    }
    return diff>0n ? [{card,diff,n}] : []
  }).sort((a,b)=>{
    const delta=b.diff*a.n-a.diff*b.n
    return delta>0n?1:delta<0n?-1:0
  })
  const out:Insight[]=[]
  const lead=risks[0]
  if (lead) {
    const impact=round(lead.diff,lead.n)
    out.push({...lead.card,title:'Первым проверить SKU '+lead.card.sku,
      detail:'Рост на штуку у '+risks.length+' SKU. На текущем объёме наибольшее превышение по одной статье ≈ '+
        (impact?rub(impact):'менее копейки')+'. '+lead.card.detail,
      action:'Сверьте тариф, состав услуг и корректировки. Без подтверждения ошибки оснований для возврата нет.'})
  } else {
    const hold=audit.find(c=>c.title==='Нет сопоставимых расходов')
    const refs=[...new Set(g.current.flatMap(r=>[...(g.before.get(r.sku)?.refs??[]),...r.refs])
      .map(s=>s.trim()).filter(Boolean))]
    out.push(hold ?? {store,status:'fact',amount:null,title:'Рост на штуку не выявлен',
      detail:g.shop.periods[0]+' → '+period+' · Только по сопоставимым статьям. Это не проверка всех списаний.'+
        (refs.length?' Источник: '+refs.join('; '):''),
      action:'Сверьте недостающие статьи и тарифы по документам.'})
  }
  const repeat=audit.find(c=>c.title==='Возможный повтор списания')
  if (repeat) out.push({...repeat,amount:null,action:'Сверьте ID операций и сторно. Совпадение сумм не подтверждает переплату.'})
  const open=audit.find(c=>c.status==='fact' && c.title==='Недостача · проверить остаток')
  if (open) out.push({...open,amount:null,title:'Отдельно: открытый остаток по акту',
    action:'Уточните статус по номеру случая. Остаток не гарантирует выплату и не относится к росту расходов.'})
  return out
}
