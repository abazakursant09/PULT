import type {PulseShop,ProfitPeriod,ProfitSku} from './types'
import type {Insight} from './types250'
type Fact={period:string;data:ProfitPeriod;unit:string;net:boolean}
type Archive=Record<string,Fact[]>
export function archive(shop:PulseShop,item:ProfitSku):Fact[]|null{
  const history=(shop as PulseShop&{archive253?:Archive}).archive253
  if(!history)return null
  if(!Object.prototype.hasOwnProperty.call(history,item.sku))return []
  const data=history[item.sku]
  if(!Array.isArray(data)||data.some(f=>f.unit!==item.unit||f.net!==item.net||
     !f.data||!Number.isSafeInteger(f.data.qty)||f.data.qty<0||f.period>shop.periods[1])||
     new Set(data.map(f=>f.period)).size!==data.length)return []
  return data.slice().sort((a,b)=>a.period.localeCompare(b.period))
}
export function equalPeriod(a:ProfitPeriod,b:ProfitPeriod){
  return (['qty','sales','refunds','fee','delivery','ads','other','previous','current'] as const).every(k=>a[k]===b[k])
}
export function archivedRows(shop:PulseShop):Insight[]{
  const result:Insight[]=[]
  for(const item of shop.profitBasis??[]){
    const data=archive(shop,item)
    if(!data?.length)continue
    const newest=data[data.length-1]
    if(newest.period!==shop.periods[1]||!equalPeriod(newest.data,item.pair[1]))continue
    result.push({group:'Архив',title:'Продано по отчётам · '+data.length+' пер.',sku:item.sku,store:shop.id,
      status:'fact',amount:null,detail:'Единица: '+item.unit+'. '+data.slice(-6).map(s=>s.period.split('/').map(d=>d.split('-').reverse().join('.')).join(' – ')+': '+s.data.qty).join('; '),
      action:'Количество до возвратов. Старую прибыль считаем только с сохранёнными затратами этого периода.'})
  }
  return result
}
