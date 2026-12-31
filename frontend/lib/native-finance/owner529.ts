import type { Shop82 } from './economy82'
import type { Insight } from './types250'
import { formatDriverMoney as rub } from './money'

function complete(span:string) {
  if (!/^\d{4}-\d{2}-\d{2}\/\d{4}-\d{2}-\d{2}$/.test(span)) return false
  const [start,end]=span.split('/')
  return start<=end && [start,end].every(d=>Number.isFinite(Date.parse(d)) &&
    new Date(d).toISOString().slice(0,10)===d)
}

export function owner529(shops:Shop82[],sections:{name:string;rows:Insight[]}[]):Insight {
  const title='Итог после расходов магазинов'
  const hold=(action:string):Insight=>({title,status:'hold',amount:null,
    detail:'Общий итог не рассчитан. Неполную сумму не показываем.',action})
  const dates=shops[0]?.periods
  if (!dates || dates.length!==2 || !complete(dates[0]) || !complete(dates[1]) ||
      dates[0].slice(-10)>=dates[1].slice(0,10))
    return hold('Укажите два полных непересекающихся периода с датами начала и конца.')
  const ids=new Set<string>()
  let total=0n
  for (const shop of shops) {
    const id=shop.id, label=shop.label||id
    if (!id.trim() || ids.has(id.trim())) return hold('Проверьте идентификаторы и уберите повтор магазина.')
    ids.add(id.trim())
    if (shop.periods.length!==2 || shop.periods.some((d,i)=>d!==dates[i]))
      return hold('Сверьте даты обоих периодов во всех магазинах: '+label+'.')
    if (shop.partial) return hold('Дополните выгрузку магазина «'+label+'».')
    const rows=(shop.native81??[]).filter(r=>dates.includes(r.period))
    if (new Set(rows.map(r=>JSON.stringify([r.period,r.sku]))).size!==rows.length)
      return hold('Уберите повтор SKU за один период в магазине «'+label+'».')
    const fact=(index:number)=>{
      const local=sections[index]?.rows.filter(r=>r.store===id)??[]
      const r=local[0]
      return local.length===1 && !r.sku && r.status==='fact' && typeof r.amount==='bigint' &&
        r.detail.includes(dates[1]) ? r.amount : null
    }
    const contribution=fact(131), owner=fact(143)
    if (contribution===null) return hold('Сверьте вклад и полноту товаров магазина «'+label+'».')
    if (owner===null || owner>contribution)
      return hold('Сверьте и подтвердите налоги, постоянные и прочие расходы магазина «'+label+'».')
    // Section 143 already deducts per-shop expenses from 131. Shared costs are not an input.
    total+=owner
  }
  return {title,status:'fact',amount:total,
    detail:dates[1]+' · Магазинов: '+ids.size+'. После расходов магазинов: '+rub(total)+
      '. Это не итоговая прибыль бизнеса. Общие расходы отдельно не вычитались, их размер неизвестен.'+
      ' Источник: вклад товаров и подтверждённые расходы магазинов.',
    action:'Сверьте общие расходы бизнеса отдельно. Вычтите один раз только то, что ещё не учтено в магазинах.'}
}
